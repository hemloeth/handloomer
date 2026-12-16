"use client"

import { createContext, useContext, useState, useEffect, useRef, useCallback, type ReactNode } from "react"
import { toast } from "sonner"
import type { Product } from "@/lib/products"
import { useAuth } from "@/context/auth-context"
import { apiGet, apiPost, apiPut, apiDelete } from "@/lib/api"
import { CartMutationQueue, type MutationOp } from "@/lib/mutation-queue"

export interface CartItem {
  product: Product
  quantity: number
}

// Keep the existing { product, quantity } format so old carts and login
// merges still work. Checkout and the cart only need a small snapshot.
function saveGuestCart(key: string, lines: (CartItem | null)[]) {
  const snapshot = lines.flatMap(line => {
    if (!line?.product) return []
    const { id, sku, name, slug, category, categorySlug, price, originalPrice,
      image, videos, fabric, color, isOnSale, isFeatured, isNew, stock } = line.product
    const product: Product = {
      id, sku, name, slug, category, categorySlug, price, originalPrice,
      image, videos: videos?.slice(0, 1), fabric, color, isOnSale, isFeatured, isNew, stock,
      images: [], description: "", details: [],
    }
    return [{ quantity: line.quantity, product }]
  })
  try {
    localStorage.setItem(key, JSON.stringify(snapshot))
  } catch {
    // Private browsing and quota limits must not interrupt cart or checkout.
  }
}

interface CartContextType {
  items: CartItem[]
  addToCart: (product: Product, quantity?: number) => void
  removeFromCart: (productId: string) => void
  updateQuantity: (productId: string, quantity: number) => void
  clearCart: () => void
  removePurchasedItems: (purchased: Array<string> | Array<{ productId: string; quantity: number }>) => void
  flushCart: () => Promise<{ success: boolean; revision: number; items: CartItem[]; error?: string }>
  reconcileCart: () => Promise<boolean>
  totalItems: number
  totalPrice: number
  isCartOpen: boolean
  setIsCartOpen: (open: boolean) => void
  isHydrated: boolean
  toastProduct: Product | null
  showToast: boolean
  isSyncing: boolean
}

// A card that only adds a product should not subscribe to drawer and sync state.
const AddToCartContext = createContext<CartContextType["addToCart"] | null>(null)

export function useAddToCart() {
  const add = useContext(AddToCartContext)
  if (!add) throw new Error("useAddToCart must be used within a CartProvider")
  return add
}

const CartContext = createContext<CartContextType | undefined>(undefined)

/**
 * Map a server cart item (populated productId) to a frontend CartItem
 */
function mapServerCartItem(serverItem: any): CartItem | null {
  const p = serverItem.productId
  if (!p || !p._id) return null

  return {
    product: {
      id: p._id.toString(),
      sku: p.sku || "",
      name: p.name || "",
      slug: (p.name || "").toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
      category: p.category || "",
      categorySlug: (p.category || "").toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
      price: p.price || 0,
      originalPrice: p.regularPrice || p.price || 0,
      image: p.mainImage || "",
      images: [p.mainImage, ...(p.galleryImages || []).map((g: any) => g.url)].filter(Boolean),
      videos: [p.videoFile, p.videoUrl].filter(Boolean),
      description: p.shortDescription || "",
      details: [
        p.material ? `Material: ${p.material}` : "",
        p.sareeSize ? `Saree Size: ${p.sareeSize}` : "",
        p.blouseSize ? `Blouse Size: ${p.blouseSize}` : "",
        p.washCare ? `Care: ${p.washCare}` : "",
      ].filter(Boolean),
      fabric: p.material || "Linen",
      color: p.color || "Multicolor",
      isOnSale: !!p.regularPrice && p.regularPrice > p.price,
      isFeatured: true,
      isNew: true,
      material: p.material,
      sareeSize: p.sareeSize,
      blouseSize: p.blouseSize,
      washCare: p.washCare,
      dispatch: p.dispatch,
      disclaimer: p.disclaimer,
      internationalNote: p.internationalNote,
      stock: typeof p.stock === 'number' ? p.stock : (p.stock ? Number(p.stock) : 0),
    } as Product,
    quantity: serverItem.quantity || 1,
  }
}


// Server-side line payload of a successful mutation — reconcile, don't trust
// the optimistic guess.
interface ServerCartResponse {
  success: boolean
  cart?: any[]
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [toastProduct, setToastProduct] = useState<Product | null>(null)
  const [showToast, setShowToast] = useState(false)
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null)
  const { user, isAuthenticated, loginEvent } = useAuth()

  // Persisted carts are SCOPED by account: one shared "cart" key let a logout
  // or account switch leave shopper A's items on shopper B's screen.
  const storageKey = isAuthenticated && user?._id ? `cart:u:${user._id}` : "handloomer:guest:cart"
  const storageKeyRef = useRef(storageKey)
  storageKeyRef.current = storageKey
  const isAuthRef = useRef(isAuthenticated)
  const itemsRef = useRef(items)
  itemsRef.current = items

  useEffect(() => {
    isAuthRef.current = isAuthenticated
  }, [isAuthenticated])

  // AuthProvider remounts the cart on identity change. Only guest data is persisted locally.
  useEffect(() => {
    if (!isAuthenticated) {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || "[]")
        if (Array.isArray(saved)) setItems(saved)
      } catch {}
    }
    setIsHydrated(true)
  }, [storageKey, isAuthenticated])

  useEffect(() => {
    if (isHydrated && !isAuthenticated) saveGuestCart(storageKey, items)
  }, [items, isHydrated, isAuthenticated, storageKey])

  // ---- Server sync queue --------------------------------------------------
  // Per-product operations are DEBOUNCED, MERGED and SERIALIZED so a burst of
  // rapid taps can never drop or reorder writes:
  //   • repeated ADDs ACCUMULATE (two quick +1 must persist +2, not replace)
  //   • SET coalesces to the latest absolute intent
  //   • REMOVE/zero supersedes anything pending for that line
  //   • CLEAR is a global barrier (flushes + awaits prior per-line work)
  // A monotonically-increasing mutation revision lets runServerOp apply the
  // server's authoritative full cart ONLY when no newer local intent exists,
  // so a slow response can never clobber what the user just did.
  const mutationRev = useRef(0)
  const accountGen = useRef(0)
  const lastSyncedQty = useRef(new Map<string, number>())

  const bumpRev = () => {
    mutationRev.current += 1
    mutationQueue.current?.bumpRevision()
    return mutationQueue.current?.getRevision() ?? mutationRev.current
  }

  const runServerOp = useCallback(async (op: MutationOp, revAtRun: number, genAtRun: number) => {
    const queue = mutationQueue.current
    const currentGen = queue?.getGeneration() ?? accountGen.current
    // Check account generation before sending request
    if (genAtRun !== currentGen) {
      return true
    }
    try {
      let data: ServerCartResponse | undefined
      if (op.kind === "set") {
        data = await apiPut("/api/cart/update", { productId: op.productId, quantity: op.quantity })
      } else if (op.kind === "add") {
        data = await apiPost("/api/cart/add", { productId: op.productId, quantity: op.quantity })
      } else if (op.kind === "remove") {
        data = await apiDelete(`/api/cart/${op.productId}`)
      } else {
        data = await apiDelete("/api/cart/clear")
      }
      // Check account generation before applying response
      const latestGen = queue?.getGeneration() ?? accountGen.current
      if (genAtRun !== latestGen) {
        return true
      }
      // AUTHORITATIVE reconciliation — but ONLY when the user has not made a
      // newer local change since this op was enqueued.
      const currentRev = queue?.getRevision() ?? mutationRev.current
      if (revAtRun === currentRev && data?.success && Array.isArray(data.cart)) {
        queue?.notifyMutationAccepted()
        const mapped = data.cart.map(mapServerCartItem).filter((i: CartItem | null): i is CartItem => i !== null)
        itemsRef.current = mapped
        setItems(mapped)
        for (const li of mapped) lastSyncedQty.current.set(li.product.id, li.quantity)
      }
      return true
    } catch (err: any) {
      console.error("Cart server sync failed:", err)
      // Check account generation before applying rollback or refetch
      const latestGen = queue?.getGeneration() ?? accountGen.current
      if (genAtRun !== latestGen) {
        return false
      }

      if (err?.status === 401) return false

      // If the server rejected because the product was deleted (404) or invalid quantity (400)
      if (err?.status === 400 || err?.status === 404) {
        if (op.kind === "set" || op.kind === "add") {
          const prev = lastSyncedQty.current.get(op.productId)
          setItems((current) => {
            const next = prev === undefined ? current.filter((i) => i.product.id !== op.productId) : current.map((i) => (i.product.id === op.productId ? { ...i, quantity: prev } : i))
            itemsRef.current = next
            return next
          })
        }
        fetchServerCart(genAtRun)
        toast.error(err?.message || "Could not update your cart.")
        return false
      }

      // For network blips or server unreachability, preserve local items so the user
      // does not have their cart wiped out while shopping or buying!
      console.warn("Cart sync network error — preserving local cart items:", err?.message || err)
      return false
    }
  }, [])

  const mutationQueue = useRef<CartMutationQueue<CartItem[]> | null>(null)
  if (!mutationQueue.current) {
    mutationQueue.current = new CartMutationQueue<CartItem[]>({
      debounceMs: 300,
      execute: async (op, scopeAtEnqueue, revAtEnqueue, genAtEnqueue) => {
        if (!isAuthRef.current) return true
        return runServerOp(op, revAtEnqueue, genAtEnqueue)
      },
      getSnapshot: () => itemsRef.current,
    })
  }

  const enqueueSync = useCallback((op: MutationOp) => {
    if (!isAuthRef.current) return
    const rev = mutationQueue.current?.getRevision()
    mutationQueue.current?.enqueue(op, rev)
  }, [])

  const flushCart = useCallback(async () => {
    if (!mutationQueue.current) {
      return { success: true, revision: 0, items: itemsRef.current }
    }
    const res = await mutationQueue.current.flush()
    return {
      success: res.success,
      revision: res.revision,
      items: res.snapshot,
      error: res.error,
    }
  }, [])

  /**
   * Fetch server cart and replace local state. Hoisted so the sync queue's
   * failure path can refetch without caring about declaration order.
   * Uses monotonic request-ordering ticket to reject out-of-order responses.
   */
  async function fetchServerCart(targetGen?: number) {
    if (!isAuthRef.current) return
    const queue = mutationQueue.current
    if (!queue) return
    const ticket = queue.startServerFetch()
    const activeGen = targetGen !== undefined ? targetGen : ticket.generation
    if (activeGen !== queue.getGeneration()) return

    try {
      const data = await apiGet('/api/cart')
      if (data?.success && Array.isArray(data.cart)) {
        const mapped = data.cart
          .map(mapServerCartItem)
          .filter((item: CartItem | null): item is CartItem => item !== null)
        const serverProductIds = mapped.map((i: CartItem) => i.product.id)
        const accepted = queue.acceptServerSnapshot(
          serverProductIds,
          ticket.scope,
          activeGen,
          ticket.revision,
          ticket.requestId
        )
        if (accepted !== false) {
          itemsRef.current = mapped
          setItems(mapped)
          for (const li of mapped) lastSyncedQty.current.set(li.product.id, li.quantity)
        }
      }
    } catch (err: any) {
      if (err?.status === 401) return
      console.error("Failed to fetch server cart:", err)
    }
  }

  const reconcileCart = useCallback(async (): Promise<boolean> => {
    if (!isAuthRef.current) return true
    const queue = mutationQueue.current
    if (!queue) return true
    const ticket = queue.startServerFetch()
    const activeGen = ticket.generation

    try {
      const data = await apiGet('/api/cart')
      if (data?.success && Array.isArray(data.cart)) {
        const mapped = data.cart
          .map(mapServerCartItem)
          .filter((item: CartItem | null): item is CartItem => item !== null)
        const serverProductIds = mapped.map((i: CartItem) => i.product.id)
        const accepted = queue.acceptServerSnapshot(
          serverProductIds,
          ticket.scope,
          activeGen,
          ticket.revision,
          ticket.requestId
        )
        if (accepted === false) {
          return false
        }

        itemsRef.current = mapped
        setItems(mapped)
        for (const li of mapped) lastSyncedQty.current.set(li.product.id, li.quantity)
        return true
      }
      return false
    } catch (err) {
      console.error("Manual cart reconciliation failed:", err)
      return false
    }
  }, [])



  /**
   * Called when loginEvent increments (user just logged in)
   * Merges localStorage cart → server → fetches merged result. Reads the
   * GUEST-scoped cart so a guest's pending
   * items survive login — and only ever merges guest data, never another
   * user's scoped cart.
   */
  const mergeCartOnLogin = async () => {
    setIsSyncing(true)
    try {
      const localCart =
        localStorage.getItem("handloomer:guest:cart")
      const localItems: CartItem[] = localCart ? JSON.parse(localCart) : []

      if (localItems.length > 0) {
        const syncPayload = localItems.map(item => ({
          productId: item.product.id,
          quantity: item.quantity,
        }))

        await apiPost('/api/cart/sync', { items: syncPayload })
        localStorage.removeItem("handloomer:guest:cart")
      }

      // Fetch the merged cart from server
      await fetchServerCart()
    } catch (err) {
      console.error("Cart merge on login failed:", err)
    } finally {
      setIsSyncing(false)
    }
  }

  // Account/scope change (logout, user switch) must RESET isolated queue state:
  useEffect(() => {
    accountGen.current += 1
    mutationQueue.current?.setScope(storageKey)
    lastSyncedQty.current.clear()
    mutationRev.current = mutationQueue.current?.getRevision() ?? (mutationRev.current + 1)
  }, [storageKey])

  const started = useRef(false)
  useEffect(() => {
    if (!isHydrated || !isAuthenticated || started.current) return
    started.current = true
    if (loginEvent) void mergeCartOnLogin()
    else void fetchServerCart()
  }, [isHydrated, isAuthenticated, loginEvent])

  useEffect(() => () => {
    isAuthRef.current = false
    mutationQueue.current?.setScope("detached")
  }, [])

  // Flush any debounced syncs when the tab hides
  useEffect(() => {
    const handleVisibility = () => {
      mutationQueue.current?.flush()
    }
    document.addEventListener("visibilitychange", handleVisibility)
    return () => document.removeEventListener("visibilitychange", handleVisibility)
  }, [])

  // ======= Cart Operations =======

  const addToCart = useCallback((product: Product, quantity = 1) => {
    const rawStock = (product as any).stock;
    if (typeof rawStock === 'number' && rawStock <= 0) {
      toast.error("Sorry, this item is currently out of stock.");
      return;
    }
    const maxQty = typeof rawStock === 'number' && rawStock > 0 ? Math.min(10, rawStock) : 10;
    bumpRev()
    setItems(currentItems => {
      const existingItem = currentItems.find(item => item.product.id === product.id)
      const next = existingItem
        ? currentItems.map(item =>
            item.product.id === product.id
              ? { ...item, quantity: Math.min(item.quantity + quantity, maxQty) }
              : item
          )
        : [...currentItems, { product, quantity: Math.min(quantity, maxQty) }]
      itemsRef.current = next
      return next
    })

    // Show toast notification
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToastProduct(product)
    setShowToast(true)
    toastTimerRef.current = setTimeout(() => setShowToast(false), 3000)

    // Sync to server if authenticated (accumulates with any pending add)
    enqueueSync({ kind: "add", productId: product.id, quantity })
  }, [enqueueSync])

  const removeFromCart = useCallback((productId: string) => {
    bumpRev()
    setItems(currentItems => {
      const next = currentItems.filter(item => item.product.id !== productId)
      itemsRef.current = next
      return next
    })
    enqueueSync({ kind: "remove", productId })
  }, [enqueueSync])

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId)
      return
    }
    const clampedQty = Math.min(quantity, 10);
    bumpRev()
    setItems(currentItems => {
      const next = currentItems.map(item =>
        item.product.id === productId ? { ...item, quantity: clampedQty } : item
      )
      itemsRef.current = next
      return next
    })
    // SET coalesces to the latest absolute intent; pending adds fold onto it.
    enqueueSync({ kind: "set", productId, quantity: clampedQty })
  }, [removeFromCart, enqueueSync])

  const clearCart = useCallback(() => {
    bumpRev()
    itemsRef.current = []
    setItems([])
    enqueueSync({ kind: "clear" })
  }, [enqueueSync])

  // Post-order local reconciliation. The backend authoritatively removes
  // EXACTLY the purchased QUANTITIES from the server cart (settle
  // -CartAfterPayment for prepaid via verify/webhook, applyCodCartAndAddress
  // for COD). The client must mirror that: decrement purchased units, keep
  // any extra units the shopper added meanwhile, and NEVER fire a destructive
  // clear-all. Idempotent — safe to call twice after a reload recovery.
  const removePurchasedItems = useCallback((purchased: Array<string> | Array<{ productId: string; quantity: number }>) => {
    const need = new Map<string, number>()
    for (const entry of purchased) {
      if (typeof entry === "string") {
        need.set(entry, Infinity) // legacy call shape: whole line
      } else {
        need.set(String(entry.productId), (need.get(String(entry.productId)) || 0) + entry.quantity)
      }
    }
    if (need.size === 0) return
    bumpRev()
    setItems(current => {
      const next: CartItem[] = []
      for (const item of current) {
        const remaining = need.get(item.product.id)
        if (remaining === undefined) { next.push(item); continue }
        if (remaining === Infinity) continue // whole line removed
        const left = item.quantity - remaining
        if (left > 0) next.push({ ...item, quantity: left })
      }
      return next
    })
    // Persist immediately — the purchase is committed server-side.
    if (!isAuthRef.current) saveGuestCart(storageKeyRef.current,
      itemsRef.current
        .map(item => {
          const remaining = need.get(item.product.id)
          if (remaining === undefined) return item
          if (remaining === Infinity) return null
          const left = item.quantity - remaining
          return left > 0 ? { ...item, quantity: left } : null
        })
    )
    // Server-side quantities for bought lines are already settled authoritatively.
    for (const pid of need.keys()) lastSyncedQty.current.delete(pid)
  }, [])

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0)
  const totalPrice = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0)

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        removePurchasedItems,
        flushCart,
        reconcileCart,
        totalItems,
        totalPrice,
        isCartOpen,
        setIsCartOpen,
        isHydrated,
        toastProduct,
        showToast,
        isSyncing,
      }}
    >
      <AddToCartContext.Provider value={addToCart}>{children}</AddToCartContext.Provider>
    </CartContext.Provider>
  )
}

export function useCart() {
  const context = useContext(CartContext)
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider")
  }
  return context
}
