"use client"

import React from "react"

import { useState, useRef, useEffect } from "react"
import { Header } from "@/components/layout/header"
import { Footer } from "@/components/layout/footer"
import { useCart } from "@/context/cart-context"
import { Button } from "@/components/ui/button"
import { CheckoutProductMedia } from "@/components/common/checkout-product-media"
import Link from "next/link"
import { toast } from "sonner"
import { useAuth } from "@/context/auth-context"
import { apiPost as postRequest, isCurrentCustomer, ApiError } from "@/lib/api"
import {
  attemptScope,
  payloadFingerprint,
  loadAttempt,
  saveAttempt,
  patchAttempt,
  clearAttempt,
  resolveAttempt,
} from "@/lib/checkout-attempt"
import { resolveCheckoutOutcome } from "@/lib/checkout-outcomes"
import { resolvePaymentDisplay } from "@/lib/order-status"
import { PreparingRetryManager, type CheckoutOperationIdentity, type ModalSession } from "@/lib/preparing-retry"
import { openRazorpayModal, loadRazorpayScript, clearCheckoutLoadingStates as clearCheckoutLoadingStatesHelper } from "@/lib/razorpay-modal"
import { Check, CreditCard, Truck, ShieldCheck, ArrowLeft, Tag, X, ChevronDown, Search, Loader2, Wallet, Smartphone } from "lucide-react"

export default function CheckoutPage() {
  const { items, totalPrice, removePurchasedItems, isHydrated, flushCart, reconcileCart } = useCart()
  const { user, isAuthenticated, isHydrated: authReady } = useAuth()
  const apiPost = async (endpoint: string, body: unknown) => {
    if (!authReady || !isCurrentCustomer(user?._id)) throw new ApiError("Checkout account changed", 409)
    return postRequest(endpoint, body)
  }
  const [step, setStep] = useState(1)
  const [stateDropdownOpen, setStateDropdownOpen] = useState(false)
  const [stateSearch, setStateSearch] = useState("")
  const stateDropdownRef = useRef<HTMLDivElement>(null)

  const indianStates = [
    { value: "AP", label: "Andhra Pradesh" },
    { value: "AR", label: "Arunachal Pradesh" },
    { value: "AS", label: "Assam" },
    { value: "BR", label: "Bihar" },
    { value: "CG", label: "Chhattisgarh" },
    { value: "GA", label: "Goa" },
    { value: "GJ", label: "Gujarat" },
    { value: "HR", label: "Haryana" },
    { value: "HP", label: "Himachal Pradesh" },
    { value: "JH", label: "Jharkhand" },
    { value: "KA", label: "Karnataka" },
    { value: "KL", label: "Kerala" },
    { value: "MP", label: "Madhya Pradesh" },
    { value: "MH", label: "Maharashtra" },
    { value: "MN", label: "Manipur" },
    { value: "ML", label: "Meghalaya" },
    { value: "MZ", label: "Mizoram" },
    { value: "NL", label: "Nagaland" },
    { value: "OD", label: "Odisha" },
    { value: "PB", label: "Punjab" },
    { value: "RJ", label: "Rajasthan" },
    { value: "SK", label: "Sikkim" },
    { value: "TN", label: "Tamil Nadu" },
    { value: "TS", label: "Telangana" },
    { value: "TR", label: "Tripura" },
    { value: "UP", label: "Uttar Pradesh" },
    { value: "UK", label: "Uttarakhand" },
    { value: "WB", label: "West Bengal" },
  ]

  const unionTerritories = [
    { value: "AN", label: "Andaman & Nicobar Islands" },
    { value: "CH", label: "Chandigarh" },
    { value: "DN", label: "Dadra & Nagar Haveli and Daman & Diu" },
    { value: "DL", label: "Delhi" },
    { value: "JK", label: "Jammu & Kashmir" },
    { value: "LA", label: "Ladakh" },
    { value: "LD", label: "Lakshadweep" },
    { value: "PY", label: "Puducherry" },
  ]

  const [orderPlaced, setOrderPlaced] = useState(false)
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false)
  // Scroll to top automatically when order is successfully placed
  React.useLayoutEffect(() => {
    if (orderPlaced) {
      window.scrollTo({ top: 0, behavior: "instant" })
    }
  }, [orderPlaced])

  const [formData, setFormData] = useState({
    email: "",
    firstName: "",
    lastName: "",
    address: "",
    landmark: "",
    city: "",
    state: "",
    pincode: "",
    phone: "",
    paymentMethod: "card"
  })

  const [isFetchingPincode, setIsFetchingPincode] = useState(false)
  const [deliveryHint, setDeliveryHint] = useState("")
  useEffect(() => {
    let active = true
    const pin = formData.pincode
    setDeliveryHint("")
    if (!/^\d{6}$/.test(pin)) return
    const timer = setTimeout(async () => {
      try {
        const { apiGet, STORE_ID } = await import("@/lib/api")
        const result = await apiGet("/api/order/check-serviceability?pincode=" + pin)
        if (!active) return
        if (result.storeId !== STORE_ID || result.pincode !== pin) throw new Error("Invalid route")
        setDeliveryHint(result.serviceable === false ? "Delivery is unavailable for this PIN code."
            : result.serviceable !== true ? "Courier availability is currently unknown."
            : result.codAvailable === false ? "Delivery available. Cash on delivery unavailable."
            : "Delivery available.")
      } catch {
        if (active) setDeliveryHint("Courier availability is currently unknown.")
      }
    }, 450)
    return () => { active = false; clearTimeout(timer) }
  }, [formData.pincode])

  useEffect(() => {
    let active = true
    setIsFetchingPincode(false)
    const fetchPincodeDetails = async () => {
      if (formData.pincode.length === 6) {
        setIsFetchingPincode(true)
        try {
          const response = await fetch(`https://api.postalpincode.in/pincode/${formData.pincode}`)
          const data = await response.json()
          if (!active) return
          if (data && data[0] && data[0].Status === "Success") {
            const postOffice = data[0].PostOffice[0]
            const fetchedState = postOffice.State
            const fetchedCity = postOffice.District || postOffice.Block
            
            const allStates = [...indianStates, ...unionTerritories]
            const stateMatch = allStates.find(s => s.label.toLowerCase() === fetchedState.toLowerCase())
            
            setFormData(prev => ({
              ...prev,
              city: fetchedCity || prev.city,
              state: stateMatch ? stateMatch.value : prev.state
            }))
            
            setFormErrors(prev => ({ ...prev, city: '', state: '', pincode: '' }))
          } else {
             setFormErrors(prev => ({ ...prev, pincode: 'Invalid PIN code' }))
          }
        } catch (error) {
          console.error("Error fetching pincode details", error)
        } finally {
          if (active) setIsFetchingPincode(false)
        }
      }
    }
    
    const timeoutId = setTimeout(() => {
      fetchPincodeDetails()
    }, 500)
    
    return () => { active = false; clearTimeout(timeoutId) }
  }, [formData.pincode])

  const filteredStates = indianStates.filter(s => s.label.toLowerCase().includes(stateSearch.toLowerCase()))
  const filteredUTs = unionTerritories.filter(s => s.label.toLowerCase().includes(stateSearch.toLowerCase()))
  const selectedStateLabel = [...indianStates, ...unionTerritories].find(s => s.value === formData.state)?.label

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (stateDropdownRef.current && !stateDropdownRef.current.contains(e.target as Node)) {
        setStateDropdownOpen(false)
        setStateSearch("")
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const [couponCode, setCouponCode] = useState("")
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string, discountAmount: number } | null>(null)
  const [couponError, setCouponError] = useState("")
  const [applyingCoupon, setApplyingCoupon] = useState(false)

  // Temporarily 0 for all orders (Free Shipping) — to restore: totalPrice >= 999 ? 0 : 199
  const shipping = 0

  // Calculate discount using backend supplied amount
  const discount = appliedCoupon ? appliedCoupon.discountAmount : 0
  const total = totalPrice + shipping - discount

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    // Allow only digits for pincode and phone
    if (name === 'pincode') {
      const digits = value.replace(/\D/g, '').slice(0, 6)
      setFormData({ ...formData, [name]: digits })
      if (formErrors.pincode) setFormErrors(prev => ({ ...prev, pincode: '' }))
      return
    }
    if (name === 'phone') {
      const digits = value.replace(/\D/g, '').slice(0, 10)
      setFormData({ ...formData, [name]: digits })
      if (formErrors.phone) setFormErrors(prev => ({ ...prev, phone: '' }))
      return
    }
    setFormData({ ...formData, [name]: value })
  }

  const [formErrors, setFormErrors] = useState<{ email: string; firstName: string; lastName: string; address: string; city: string; pincode: string; phone: string; state: string }>({
    email: '',
    firstName: '',
    lastName: '',
    address: '',
    city: '',
    pincode: '',
    phone: '',
    state: '',
  })

  const validateAndContinue = () => {
    const errors = { email: '', firstName: '', lastName: '', address: '', city: '', pincode: '', phone: '', state: '' }
    let hasError = false

    if (!formData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errors.email = 'Please enter a valid email address'
      hasError = true
    }

    if (!formData.firstName.trim()) {
      errors.firstName = 'First name is required'
      hasError = true
    }

    if (!formData.address.trim()) {
      errors.address = 'Address is required'
      hasError = true
    }

    if (!formData.city.trim()) {
      errors.city = 'City is required'
      hasError = true
    }

    if (!formData.state) {
      errors.state = 'Please select a state'
      hasError = true
    }

    if (!formData.pincode || formData.pincode.length !== 6) {
      errors.pincode = 'Enter a valid 6-digit PIN code'
      hasError = true
    }

    if (!formData.phone || formData.phone.length !== 10) {
      errors.phone = 'Enter a valid 10-digit phone number'
      hasError = true
    } else if (!/^[6-9]/.test(formData.phone)) {
      errors.phone = 'Phone number must start with 6, 7, 8 or 9'
      hasError = true
    }

    setFormErrors(errors)
    if (!hasError) {
      setStep(2)
    }
  }

  const handleApplyCoupon = async () => {
    setCouponError("")

    if (!isAuthenticated) {
      setCouponError("Coupons are only available for signed-in accounts. Please log in to apply coupons.")
      return
    }

    if (!couponCode.trim()) {
      setCouponError("Please enter a coupon code")
      return
    }

    setApplyingCoupon(true)
    try {
      const { apiPost } = await import("@/lib/api")
      const result = await apiPost('/api/coupon/apply', {
        code: couponCode,
        subtotal: totalPrice
      })

      if (result.success && result.coupon) {
        setAppliedCoupon({
          code: result.coupon.code,
          discountAmount: result.coupon.discountAmount
        })
        setCouponCode("")
      }
    } catch (error: any) {
      setCouponError(error.message || "Invalid or expired coupon")
      setAppliedCoupon(null)
    } finally {
      setApplyingCoupon(false)
    }
  }

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null)
    setCouponCode("")
    setCouponError("")
  }

  const [isPlacingOrder, setIsPlacingOrder] = useState(false)
  const [placedOrderId, setPlacedOrderId] = useState("")
  const [placedDbId, setPlacedDbId] = useState<string>()
  const [authoritativeOrder, setAuthoritativeOrder] = useState<any>(null)

  // Fetch authoritative server order details upon order completion if not already provided
  useEffect(() => {
    if (authReady && orderPlaced && placedOrderId && !authoritativeOrder) {
      let active = true;
      (async () => {
        try {
          const { apiGet, apiPost } = await import("@/lib/api");
          // If authenticated, fetch via user order endpoint
          if (isAuthenticated) {
            if (!placedDbId || !/^[a-f\d]{24}$/i.test(placedDbId)) return;
            const res = await apiGet(`/api/order/${placedDbId}`);
            if (active && res?.success && res.order?.orderId === placedOrderId && res.order._id === placedDbId) {
              setAuthoritativeOrder(res.order);
            }
            return;
          }
          // For guests or unauthenticated context, track securely via orderId + email
          const customerEmail = formData.email || (user as any)?.email;
          if (customerEmail) {
            const res = await apiPost('/api/order/track-public', {
              orderId: placedOrderId,
              email: customerEmail,
            });
            if (active && res?.success && res.order?.orderId === placedOrderId) {
              setAuthoritativeOrder(res.order);
            }
          }
        } catch (e) {
          // Keep form fallback if query fails
        }
      })();
      return () => { active = false; };
    }
  }, [authReady, orderPlaced, placedOrderId, placedDbId, authoritativeOrder, isAuthenticated, formData.email, user])
  const [paymentPending, setPaymentPending] = useState(false)
  const [pendingOrderId, setPendingOrderId] = useState("")

  // ---- Persisted checkout attempt (spec §5) ------------------------------
  const scope = attemptScope(user as any, isAuthenticated)
  const recoveredRef = useRef(false)
  const [pendingOrder, setPendingOrder] = useState<{
    orderId: string
    token?: string
    dbId?: string
    purchasedLines?: Array<{ productId: string; quantity: number }>
    outcome?: string
    paymentStatus?: string
    razorpayOrderId?: string
    amount?: number
    currency?: string
    key?: string
    preferredMethod?: string
  } | null>(null)
  const [isResumingPayment, setIsResumingPayment] = useState(false)
  const [isCheckingPending, setIsCheckingPending] = useState(false)

  // Bounded preparing retry manager with exponential backoff & lifecycle coordination
  const retryManagerRef = useRef<PreparingRetryManager>(new PreparingRetryManager())

  const cancelPreparingRetry = () => {
    retryManagerRef.current.cancel()
  }

  // Clean up timers and in-flight operations on unmount
  useEffect(() => {
    return () => {
      retryManagerRef.current.invalidateAll()
    }
  }, [])

  // Invalidate in-flight operations when account scope changes
  useEffect(() => {
    retryManagerRef.current.invalidateAll()
    setIsVerifyingPayment(false)
  }, [scope])

  const finalizeSuccess = (orderId: string, purchased?: Array<{ productId: string; quantity: number }>, orderData?: any, dbId?: string) => {
    if (!retryManagerRef.current.deduplicateSuccess(orderId)) return
    retryManagerRef.current.reset()
    const linesToSettle = purchased || pendingOrder?.purchasedLines || loadAttempt(scope)?.purchasedLines
    clearAttempt(scope)
    setPendingOrder(null)
    if (linesToSettle) removePurchasedItems(linesToSettle)
    setPlacedDbId(dbId)
    if (orderData?.orderId === orderId) setAuthoritativeOrder(orderData)
    setPlacedOrderId(orderId)
    setIsVerifyingPayment(false)
    setOrderPlaced(true)
  }

  const showPending = (o: {
    orderId: string
    token?: string
    dbId?: string
    purchasedLines?: Array<{ productId: string; quantity: number }>
    outcome?: string
    paymentStatus?: string
    razorpayOrderId?: string
    amount?: number
    currency?: string
    key?: string
    preferredMethod?: string
  }) => {
    setPendingOrderId(o.orderId)
    setPendingOrder(o)
    setPaymentPending(true)
  }

  // Centralized terminal transition: safely exits pending screen, clears attempt when definitive, resets spinners
  const transitionToTerminal = (message?: string, options?: { clearAttemptData?: boolean }) => {
    retryManagerRef.current.reset()
    const shouldClear = options?.clearAttemptData !== false
    if (shouldClear) {
      clearAttempt(scope)
    }
    setPendingOrder(null)
    setPendingOrderId("")
    setPaymentPending(false)
    setIsPlacingOrder(false)
    setIsResumingPayment(false)
    setIsCheckingPending(false)
    if (message) {
      toast.error(message)
    }
  }

  // Centralized held transition: displays holding explanation, keeps recovery state
  const transitionToHeld = (message?: string, orderDetails?: any) => {
    retryManagerRef.current.reset()
    setIsPlacingOrder(false)
    setIsResumingPayment(false)
    setIsCheckingPending(false)
    patchAttempt(scope, { phase: "pending_recovery", outcome: "held" })
    if (orderDetails) {
      showPending({
        orderId: orderDetails.orderId,
        token: orderDetails.token || orderDetails.checkoutToken,
        dbId: orderDetails.dbId || orderDetails._id,
        purchasedLines: orderDetails.purchasedLines,
        outcome: "held",
        paymentStatus: orderDetails.paymentStatus,
      })
    }
    toast.warning(message || "Your order is currently held for review by the store.")
  }

  // Centralized verification pending transition: keeps attempt, shows status
  const transitionToVerificationPending = (message?: string) => {
    retryManagerRef.current.cancel()
    setIsPlacingOrder(false)
    setIsResumingPayment(false)
    setIsCheckingPending(false)
    patchAttempt(scope, { phase: "awaiting_verify" })
    toast.info(message || "Payment confirmation is in flight. Please re-check in a moment.")
  }

  // Authoritative outcome dispatcher shared by all checkout paths
  const applyResolvedOutcome = async (
    resp: any,
    context: {
      orderId?: string
      token?: string
      dbId?: string
      purchasedLines?: Array<{ productId: string; quantity: number }>
    },
    parentOp?: CheckoutOperationIdentity | null
  ) => {
    const resolved = resolveCheckoutOutcome(resp, context)
    const orderId = resolved.orderId || context.orderId
    const token = ('token' in resolved && resolved.token) || context.token
    const dbId = ('dbId' in resolved && resolved.dbId) || context.dbId
    const purchasedLines = context.purchasedLines

    if (orderId) {
      retryManagerRef.current.associateOrderId(orderId)
    }

    switch (resolved.kind) {
      case "held": {
        transitionToHeld(resolved.message, {
          orderId,
          token,
          dbId,
          purchasedLines,
        })
        return
      }
      case "terminal": {
        transitionToTerminal(resolved.message)
        return
      }
      case "preparing": {
        const currentAttemptId = orderId || token || "default"
        const result = retryManagerRef.current.scheduleRetry({
          attemptId: currentAttemptId,
          onExecute: () => {
            const activeAttempt = loadAttempt(scope)
            const activeId = activeAttempt?.orderId || activeAttempt?.checkoutToken || activeAttempt?.keyId
            if (activeId === currentAttemptId || !activeId) {
              resumePendingPayment()
            }
          },
          onExhausted: () => {
            setIsPlacingOrder(false)
            setIsResumingPayment(false)
            setIsCheckingPending(false)
            patchAttempt(scope, { phase: "pending_recovery" })
            if (orderId) {
              showPending({
                orderId,
                token,
                dbId,
                purchasedLines,
                outcome: "pending_recovery",
              })
            }
            toast.info("Payment preparation is taking longer than usual. Your order is safe — tap 'Resume Payment' or 'Re-check' whenever you are ready.")
          },
        })

        if (result.scheduled) {
          patchAttempt(scope, { phase: "placing" })
          toast.info(resolved.message)
        }
        return
      }
      case "verification_pending": {
        transitionToVerificationPending(resolved.message)
        return
      }
      case "pending_recovery": {
        setIsPlacingOrder(false)
        setIsResumingPayment(false)
        setIsCheckingPending(false)
        patchAttempt(scope, { phase: "pending_recovery" })
        if (orderId) {
          showPending({
            orderId,
            token,
            dbId,
            purchasedLines,
            outcome: "pending_recovery",
          })
        }
        toast.warning(resolved.message || "Payment status is pending reconciliation.")
        return
      }
      case "awaiting_payment": {
        cancelPreparingRetry()
        patchAttempt(scope, {
          phase: "awaiting_payment",
          razorpayOrderId: resolved.razorpayOrderId,
          amount: resolved.amount,
          currency: resolved.currency,
          keyId: resolved.key,
        })
        await openRazorpayCheckout({
          orderId: orderId!,
          dbId,
          token,
          razorpayOrderId: resolved.razorpayOrderId,
          amount: resolved.amount,
          currency: resolved.currency,
          key: resolved.key,
          purchasedLines,
          parentOp,
        })
        return
      }
      case "success": {
        // Initial checkout returns a flat summary. Verification nests it under order.
        const summary = resp?.order ?? (resp?.pricing && resp?.paymentMethod ? {
          orderId: resp.orderId,
          pricing: resp.pricing,
          payment: { method: resp.paymentMethod, status: resp.paymentStatus },
          isZeroPayable: resp.isZeroPayable,
        } : undefined)
        finalizeSuccess(orderId!, purchasedLines, summary, dbId)
        return
      }
      case "unknown":
      default: {
        setIsPlacingOrder(false)
        setIsResumingPayment(false)
        setIsCheckingPending(false)
        patchAttempt(scope, { phase: "pending_recovery" })
        if (orderId) {
          showPending({
            orderId,
            token,
            dbId,
            purchasedLines,
            outcome: "pending_recovery",
          })
        }
        toast.warning(resolved.message || "Payment gateway returned an unknown status.")
        return
      }
    }
  }

  const [isAbandoningOrder, setIsAbandoningOrder] = useState(false)

  const handleCancelOrderAndReset = async () => {
    const a = loadAttempt(scope)
    const orderId = pendingOrder?.orderId || a?.orderId
    const token = pendingOrder?.token || a?.checkoutToken || a?.recoverySecret

    if (orderId) {
      setIsAbandoningOrder(true)
      try {
        const res = await apiPost('/api/order/abandon-checkout', {
          orderId,
          checkoutToken: token,
          reason: "Customer cancelled checkout to start fresh",
        })
        if (res?.success) {
          toast.success(`Order #${orderId} cancelled and reserved items returned to store.`)
          transitionToTerminal("Previous checkout reset. You can now adjust your cart or details and place a fresh order.")
          return
        }
      } catch (err: any) {
        const code = err?.data?.code || ""
        const status = err?.status || 0

        // If backend reports payment was captured (HTTP 409 PAYMENT_CAPTURED)
        if (status === 409 && (code === "PAYMENT_CAPTURED" || !code)) {
          toast.info("A payment was detected for this order. Checking payment status...")
          await recheckPending()
          return
        }

        // If payment held for review (HTTP 409 PAYMENT_HELD)
        if (status === 409 && code === "PAYMENT_HELD") {
          transitionToHeld(err?.data?.message || "Order held for review.")
          return
        }

        // If gateway unavailable or timed out (HTTP 503)
        if (status === 503 || code === "GATEWAY_UNAVAILABLE" || code === "GATEWAY_TIMEOUT" || code === "RECONCILIATION_ERROR") {
          toast.error(err?.data?.message || err?.message || "Payment gateway is currently unreachable. Order and reserved items have been preserved.")
          return
        }

        // For any other error (network blip, transient 5xx): FAIL CLOSED, do not clear the attempt!
        toast.error(err?.message || "Could not cancel pending order with the store. Checkout attempt preserved.")
        return
      } finally {
        setIsAbandoningOrder(false)
      }
    } else {
      // No active order found, safe to reset
      transitionToTerminal("Session reset. You can now start a fresh checkout.")
    }
  }

  const handleLeavePendingAndStartFresh = () => {
    const a = loadAttempt(scope)
    const orderId = pendingOrder?.orderId || a?.orderId
    if (orderId && a?.paymentStatus === "paid") {
      toast.info("Your order payment has been confirmed.")
      finalizeSuccess(orderId, a?.purchasedLines, undefined, pendingOrder?.dbId || a?.orderDbId)
      return
    }
    if (a?.phase === "awaiting_verify") {
      toast.warning("Payment verification is still in progress. Please re-check before starting a fresh checkout.")
      return
    }
    if (orderId) {
      toast.info(`Note: Order #${orderId} will remain reserved until the ~15 minute payment window expires, after which it will automatically be released.`)
    }
    transitionToTerminal("Session reset. You can now start a fresh checkout.")
  }

  const handleStartNewCheckout = handleCancelOrderAndReset

  // One-shot reload recovery: settle an attempt whose outcome was interrupted.
  useEffect(() => {
    if (recoveredRef.current || !authReady || !isHydrated) return
    recoveredRef.current = true
    const a = loadAttempt(scope)
    if (!a) return
    if (a.phase === "confirmed") { clearAttempt(scope); return }
    if (!a.orderId) return
    const aToken = a.checkoutToken || a.recoverySecret
    if (a.phase === "pending_recovery") {
      showPending({
        orderId: a.orderId,
        token: aToken,
        dbId: a.orderDbId,
        purchasedLines: a.purchasedLines,
        outcome: a.outcome || "pending_recovery",
        paymentStatus: a.paymentStatus,
        razorpayOrderId: a.razorpayOrderId,
        amount: a.amount,
        currency: a.currency,
        key: a.keyId,
      })
      return
    }
    if (a.phase === "awaiting_verify" && a.paymentStatus !== "paid") {
      const op = retryManagerRef.current.startOperation(scope, a.key || a.orderId)
      if (!op) return
      if (a.orderId) retryManagerRef.current.associateOrderId(a.orderId)
      ;(async () => {
        try {
          const d = await apiPost("/api/order/verify-payment", { orderId: a.orderId, checkoutToken: aToken })
          if (!retryManagerRef.current.isOperationValid(op)) return
          await applyResolvedOutcome(d, { orderId: a.orderId, token: aToken, dbId: a.orderDbId, purchasedLines: a.purchasedLines }, op)
        } catch {
          if (!retryManagerRef.current.isOperationValid(op)) return
          showPending({
            orderId: a.orderId!,
            token: aToken,
            dbId: a.orderDbId,
            purchasedLines: a.purchasedLines,
            outcome: a.outcome || "pending_recovery",
            paymentStatus: a.paymentStatus,
            razorpayOrderId: a.razorpayOrderId,
            amount: a.amount,
            currency: a.currency,
            key: a.keyId,
          })
        } finally {
          retryManagerRef.current.endOperation(op)
        }
      })()
      return
    }
    // If awaiting_payment (unpaid resumable), surface on pending screen so user can resume payment
    if (a.phase === "awaiting_payment") {
      showPending({
        orderId: a.orderId,
        token: aToken,
        dbId: a.orderDbId,
        purchasedLines: a.purchasedLines,
        outcome: "awaiting_payment",
        paymentStatus: a.paymentStatus,
        razorpayOrderId: a.razorpayOrderId,
        amount: a.amount,
        currency: a.currency,
        key: a.keyId,
      })
      return
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, authReady, scope])

  // Shared helper to clear checkout loading states across all flows (initial, resume, recheck)
  const clearCheckoutLoadingStates = (identity?: CheckoutOperationIdentity | ModalSession | null) => {
    setIsVerifyingPayment(false)
    return clearCheckoutLoadingStatesHelper(
      scope,
      retryManagerRef.current,
      {
        setIsPlacingOrder,
        setIsResumingPayment,
        setIsCheckingPending,
      },
      identity
    )
  }

  // Open the Razorpay modal for an existing or newly prepared gateway order
  const openRazorpayCheckout = async (params: {
    orderId: string
    dbId?: string
    token?: string
    razorpayOrderId: string
    amount: number
    currency: string
    key?: string
    preferredMethod?: string
    prefill?: { name?: string; email?: string; contact?: string }
    purchasedLines?: Array<{ productId: string; quantity: number }>
    parentOp?: CheckoutOperationIdentity | null
  }) => {
    return openRazorpayModal({
      ...params,
      scope,
      preferredMethod: params.preferredMethod || pendingOrder?.preferredMethod || formData.paymentMethod,
      retryManager: retryManagerRef.current,
      prefill: {
        name: params.prefill?.name || `${formData.firstName} ${formData.lastName}`.trim(),
        email: params.prefill?.email || formData.email,
        contact: params.prefill?.contact || formData.phone,
      },
      onVerify: async (response: any, verifyOp: CheckoutOperationIdentity) => {
        try {
          setIsVerifyingPayment(true)
          setIsPlacingOrder(true)
          patchAttempt(scope, { phase: "awaiting_verify" })
          const body: any = {
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            orderId: params.orderId,
          }
          const tokenNow = params.token || loadAttempt(scope)?.checkoutToken || loadAttempt(scope)?.recoverySecret
          if (tokenNow) body.checkoutToken = tokenNow

          // Enforce minimum display time (800ms) for the verification loader so the customer sees
          // "Confirming Your Payment" without any jarring flicker or flash of the checkout form
          const [verifyData] = await Promise.all([
            apiPost('/api/order/verify-payment', body),
            new Promise((resolve) => setTimeout(resolve, 800)),
          ])

          if (!retryManagerRef.current.isOperationValid(verifyOp)) return

          if (verifyData?.order) {
            setAuthoritativeOrder(verifyData.order)
          }

          await applyResolvedOutcome(verifyData, {
            orderId: params.orderId,
            token: params.token,
            dbId: params.dbId,
            purchasedLines: params.purchasedLines,
          }, verifyOp)
        } catch (verifyErr: any) {
          if (!retryManagerRef.current.isOperationValid(verifyOp)) return
          if (verifyErr instanceof ApiError && verifyErr.status >= 500) {
            patchAttempt(scope, { phase: "pending_recovery" })
            showPending({
              orderId: params.orderId,
              token: params.token,
              dbId: params.dbId,
              purchasedLines: params.purchasedLines,
              outcome: "pending_recovery",
            })
            toast.warning("Payment confirmation is delayed — your order is safe and will reconcile automatically.")
          } else if (!(verifyErr instanceof ApiError) || verifyErr.status === 408 || verifyErr.status >= 500) {
            patchAttempt(scope, { phase: "pending_recovery" })
            showPending({
              orderId: params.orderId,
              token: params.token,
              dbId: params.dbId,
              purchasedLines: params.purchasedLines,
              outcome: "pending_recovery",
            })
            toast.warning("Could not confirm the payment just now — it will be reconciled automatically if money was deducted.")
          } else {
            toast.error(verifyErr.message || "Could not verify payment. If money was deducted it will be confirmed automatically.")
          }
        } finally {
          if (retryManagerRef.current.endOperation(verifyOp)) {
            clearCheckoutLoadingStates(verifyOp)
          }
        }
      },
      onDismiss: async () => {
        // Fast verification check: Did payment complete via webhook or mobile UPI app?
        const a = loadAttempt(scope)
        const orderId = params.orderId || a?.orderId
        const token = params.token || a?.checkoutToken || a?.recoverySecret
        if (orderId) {
          try {
            const checkData = await apiPost('/api/order/verify-payment', {
              orderId,
              checkoutToken: token,
            })
            // Case B: Payment succeeded but modal closed (external UPI app / delayed callback)
            if (checkData?.status === "paid" || checkData?.outcome === "paid") {
              const op = retryManagerRef.current.startOperation(scope, orderId)
              if (op) {
                await applyResolvedOutcome(checkData, {
                  orderId,
                  token,
                  dbId: params.dbId,
                  purchasedLines: params.purchasedLines,
                }, op)
                setIsVerifyingPayment(false)
                return
              }
            }
            // Case C: Payment verification is uncertain / bank confirmation pending
            if (checkData?.outcome === "verification_pending") {
              clearCheckoutLoadingStates()
              patchAttempt(scope, { phase: "awaiting_payment" })
              showPending({
                orderId,
                token,
                dbId: params.dbId,
                purchasedLines: params.purchasedLines,
                outcome: "verification_pending",
                paymentStatus: "pending",
                razorpayOrderId: params.razorpayOrderId,
                amount: params.amount,
                currency: params.currency,
                key: params.key,
              })
              toast.info("Payment Confirmation Pending: We are confirming the transaction with your bank. If money was debited, it will confirm automatically.", {
                duration: 7000,
              })
              return
            }
          } catch {
            // Dismissed without payment or check errored
          }
        }

        // Case A: Customer closed modal without paying
        clearCheckoutLoadingStates()
        patchAttempt(scope, { phase: "awaiting_payment" })
        if (orderId) {
          showPending({
            orderId,
            token,
            dbId: params.dbId,
            purchasedLines: params.purchasedLines,
            outcome: "payable",
            paymentStatus: "pending",
            razorpayOrderId: params.razorpayOrderId,
            amount: params.amount,
            currency: params.currency,
            key: params.key,
          })
        }
        toast.error("Payment Not Completed: You closed the payment window before completing the transaction. Tap 'Resume Payment' to complete your order.", {
          duration: 7000,
        })
      },
      onFailure: (response: any) => {
        toast.error(response?.error?.description || "Payment did not complete. You can retry with another method, or it will be reconciled automatically.", {
          duration: 6000,
        })
        // In-modal retries keep the same payment backdrop.
      },
      onOpened: () => {
        // Render before Razorpay closes, including the gap before its success callback.
        setIsVerifyingPayment(true)
      },
      onErrorState: (message: string) => {
        clearCheckoutLoadingStates()
        patchAttempt(scope, { phase: "awaiting_payment" })
        toast.error(message)
      },
    })
  }

  // Authoritatively resume payment for an existing unpaid attempt
  const resumePendingPayment = async () => {
    const a = loadAttempt(scope)
    const attemptId = a?.key || pendingOrder?.orderId || a?.orderId || "default"
    const orderId = pendingOrder?.orderId || a?.orderId
    const token = pendingOrder?.token || a?.checkoutToken || a?.recoverySecret
    if (!orderId && !a?.key) {
      toast.error("No pending order or checkout attempt found to resume.")
      return
    }

    const op = retryManagerRef.current.startOperation(scope, attemptId)
    if (!op) return
    if (orderId) {
      retryManagerRef.current.associateOrderId(orderId)
    }
    setIsResumingPayment(true)
    try {
      // 1. Authoritative check: if an order exists, query backend for authoritative eligibility
      if (orderId) {
        const d = await apiPost("/api/order/verify-payment", { orderId, checkoutToken: token })
        if (!retryManagerRef.current.isOperationValid(op)) return
        await applyResolvedOutcome(d, {
          orderId,
          token,
          dbId: pendingOrder?.dbId || a?.orderDbId,
          purchasedLines: pendingOrder?.purchasedLines || a?.purchasedLines,
        }, op)
        return
      }

      // 2. If no orderId exists yet or gateway initialization needs replaying:
      // Strictly verify cart synchronization first
      const flushResult = await flushCart()
      if (!retryManagerRef.current.isOperationValid(op)) return
      if (!flushResult.success) {
        toast.error("Cart synchronization failed: " + (flushResult.error || "Please resolve cart issues before proceeding."))
        return
      }

      // 3. Replay with canonical immutable order data
      const orderData = a?.canonicalOrderData
      if (!orderData) {
        transitionToTerminal("Original checkout attempt data is missing. Please start a new checkout.")
        return
      }

      const replayRes = await apiPost('/api/order', orderData)
      if (!retryManagerRef.current.isOperationValid(op)) return
      if (replayRes?.success && replayRes?.order) {
        const o = replayRes.order
        const purchasedLines = a?.purchasedLines || []
        if (o.orderId) {
          retryManagerRef.current.associateOrderId(o.orderId)
        }
        await applyResolvedOutcome(o, {
          orderId: o.orderId,
          token: o.checkoutToken || token,
          dbId: o._id,
          purchasedLines,
        }, op)
        return
      } else {
        toast.error(replayRes?.message || "Failed to resume order creation.")
      }
    } catch (err: any) {
      if (!retryManagerRef.current.isOperationValid(op)) return
      if (err instanceof ApiError && (err.status === 404 || err.status === 403 || err.status === 409)) {
        transitionToTerminal(err.message || "This checkout attempt is no longer valid. Please start a fresh checkout.")
      } else {
        toast.error(err.message || "Could not resume payment. Please try again.")
      }
    } finally {
      if (retryManagerRef.current.endOperation(op)) {
        setIsResumingPayment(false)
      }
    }
  }

  // Manual "Re-check payment" from the pending screen
  const recheckPending = async () => {
    if (!pendingOrder) return
    const a = loadAttempt(scope)
    const attemptId = a?.key || pendingOrder.orderId
    const op = retryManagerRef.current.startOperation(scope, attemptId)
    if (!op) return
    if (pendingOrder.orderId) {
      retryManagerRef.current.associateOrderId(pendingOrder.orderId)
    }
    setIsCheckingPending(true)
    try {
      const d = await apiPost("/api/order/verify-payment", { orderId: pendingOrder.orderId, checkoutToken: pendingOrder.token })
      if (!retryManagerRef.current.isOperationValid(op)) return
      await applyResolvedOutcome(d, pendingOrder, op)
    } catch (err: any) {
      if (!retryManagerRef.current.isOperationValid(op)) return
      if (err instanceof ApiError && (err.status === 404 || err.status === 403 || err.status === 409)) {
        transitionToTerminal("This checkout attempt can no longer be recovered.")
        return
      }
      toast.message("Could not reach the server — please try again in a moment.")
    } finally {
      if (retryManagerRef.current.endOperation(op)) {
        setIsCheckingPending(false)
      }
    }
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    const existingAttempt = loadAttempt(scope)
    const initialAttemptId = existingAttempt?.key || `att_${Date.now().toString(36)}`
    const op = retryManagerRef.current.startOperation(scope, initialAttemptId)
    if (!op) return
    setIsPlacingOrder(true)

    // Await mutation queue flush to obtain a consistent snapshot
    let flushResult = await flushCart()
    if (!retryManagerRef.current.isOperationValid(op)) return
    if (!flushResult.success) {
      const initialItems = [...items]
      const reconciled = await reconcileCart()
      if (!retryManagerRef.current.isOperationValid(op)) return
      if (reconciled) {
        flushResult = await flushCart()
        if (!retryManagerRef.current.isOperationValid(op)) return
        const newItems = flushResult.items || []
        const changed =
          newItems.length !== initialItems.length ||
          newItems.some((ni) => {
            const oi = initialItems.find((i) => i.product.id === ni.product.id)
            return !oi || oi.quantity !== ni.quantity
          })
        if (changed) {
          toast.info("Your cart was updated to match the saved server cart. Please review your order before placing it.")
          if (retryManagerRef.current.endOperation(op)) setIsPlacingOrder(false)
          return
        }
      }
    }
    if (!flushResult.success) {
      toast.error("Could not sync your cart with the server. Please check your connection and try again.")
      if (retryManagerRef.current.endOperation(op)) setIsPlacingOrder(false)
      return
    }

    const snapshotItems = flushResult.items
    if (!snapshotItems || snapshotItems.length === 0) {
      toast.error("Your cart is empty. Please add items to checkout.")
      if (retryManagerRef.current.endOperation(op)) setIsPlacingOrder(false)
      return
    }

    const outOfStockLine = snapshotItems.find(it => typeof (it.product as any).stock === 'number' && (it.product as any).stock <= 0)
    if (outOfStockLine) {
      toast.error(`"${outOfStockLine.product.name}" is out of stock. Please remove it from your cart.`)
      if (retryManagerRef.current.endOperation(op)) setIsPlacingOrder(false)
      return
    }

    // Build BOTH purchasedLines and orderItems from the same accepted snapshot
    const purchasedLines = snapshotItems.map((i) => ({ productId: i.product.id, quantity: i.quantity }))

    try {
      const orderItems = snapshotItems.map(item => ({
        productId: item.product.id,
        name: item.product.name,
        price: item.product.price,
        quantity: item.quantity,
        image: item.product.image,
        sku: item.product.sku || "",
      }))
      const shippingAddress = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.phone,
        address: formData.address,
        landmark: formData.landmark,
        city: formData.city,
        state: formData.state,
        pincode: formData.pincode,
      }
      const couponCode = appliedCoupon?.code || ""

      // Same scope + same canonical payload => the SAME persisted key; any
      // change (address/coupon/method/cart) starts a fresh attempt.
      const fingerprint = payloadFingerprint({ items: purchasedLines, shippingAddress, paymentMethod: formData.paymentMethod, couponCode })
      let { attempt } = resolveAttempt(scope, fingerprint)
      retryManagerRef.current.associateOrderId(attempt.key)

      const orderData = {
        items: orderItems,
        shippingAddress,
        paymentMethod: formData.paymentMethod,
        couponCode,
        discount,
        checkoutKey: attempt.key,
        checkoutRecoverySecret: attempt.recoverySecret,
      }
      patchAttempt(scope, { canonicalOrderData: orderData, purchasedLines })

      let data: any
      try {
        data = await apiPost('/api/order', orderData)
      } catch (placeErr: any) {
        if (!retryManagerRef.current.isOperationValid(op)) return
        const code = placeErr instanceof ApiError ? placeErr.data?.code : undefined
        const status = placeErr instanceof ApiError ? placeErr.status : undefined
        // DEFINITIVE conflict for THIS key (changed payload / expired attempt):
        // start a fresh attempt and retry exactly once — replace active attempt reference!
        if (code === 'CHECKOUT_CONFLICT' || code === 'CHECKOUT_ATTEMPT_FAILED') {
          clearAttempt(scope)
          const retry = resolveAttempt(scope, fingerprint)
          attempt = retry.attempt
          retryManagerRef.current.associateOrderId(attempt.key)
          const retryOrderData = {
            ...orderData,
            checkoutKey: attempt.key,
            checkoutRecoverySecret: attempt.recoverySecret,
          }
          // Persist canonical payload BEFORE sending the retry request
          patchAttempt(scope, { canonicalOrderData: retryOrderData, purchasedLines })
          try {
            data = await apiPost('/api/order', retryOrderData)
          } catch (retryErr: any) {
            throw retryErr
          }
        } else if (
          !(placeErr instanceof ApiError) || // raw network failure — outcome unknown
          code === 'CHECKOUT_IN_PROGRESS' ||
          status === 408 ||
          status === 429 ||
          (typeof status === 'number' && status >= 500)
        ) {
          // UNCERTAIN execution: an order MAY already exist server-side. Keep the
          // SAME key + secret so a retry REPLAYS the attempt instead of making a
          // duplicate (this is the core lost-response fix).
          patchAttempt(scope, { phase: attempt.orderId ? 'pending_recovery' : 'placing' })
          if (attempt.orderId) {
            showPending({ orderId: attempt.orderId, token: attempt.checkoutToken || attempt.recoverySecret, dbId: attempt.orderDbId })
            toast.warning('We could not reach the server, but your order may already be placed. Use “Re-check payment” — do not place it again.')
          } else {
            toast.warning('We could not confirm your order was received. Please tap “Place Order” again — it will not create a duplicate.')
          }
          return
        } else {
          // DEFINITIVE rejection (validation / auth): no order was created, so it
          // is safe to clear the key and surface the reason.
          transitionToTerminal(placeErr.message || "Failed to place order.")
          throw placeErr
        }
      }

      if (!retryManagerRef.current.isOperationValid(op)) return

      if (data.success && data.order) {
        const o = data.order
        const guestToken = o.checkoutToken || attempt.recoverySecret
        o.checkoutToken = guestToken
        retryManagerRef.current.associateOrderId(o.orderId)
        patchAttempt(scope, {
          phase: "awaiting_payment",
          orderId: o.orderId,
          orderDbId: o._id,
          checkoutToken: guestToken,
          paymentStatus: o.paymentStatus,
          outcome: o.outcome,
          purchasedLines,
        })

        await applyResolvedOutcome(data.order, {
          orderId: o.orderId,
          token: guestToken,
          dbId: o._id,
          purchasedLines,
        }, op)
        return
      }
    } catch (error: any) {
      if (!retryManagerRef.current.isOperationValid(op)) return
      toast.error(error.message || "Failed to place order. Please try again.")
    } finally {
      if (retryManagerRef.current.endOperation(op)) {
        setIsPlacingOrder(false)
      }
    }
  }

  if (!authReady || !isHydrated) {
    return (
      <main className="min-h-screen">
        <Header />
        <div 
          className="min-h-[80vh] flex items-center justify-center px-4 md:px-8"
          style={{ paddingTop: 'calc(var(--header-offset) + 2rem)' }}
        >
          <div className="animate-pulse text-muted-foreground">Loading checkout...</div>
        </div>
        <Footer />
      </main>
    )
  }

  if (items.length === 0 && !orderPlaced && !paymentPending && !isVerifyingPayment) {
    return (
      <main className="min-h-screen">
        <Header />
        <div 
          className="min-h-[80vh] flex items-center justify-center px-4 md:px-8"
          style={{ paddingTop: 'calc(var(--header-offset) + 2rem)' }}
        >
          <div className="text-center px-4">
            <h1 className="font-serif text-3xl mb-4">Your cart is empty</h1>
            <p className="text-muted-foreground mb-8">Add some products to checkout</p>
            <Link href="/collections">
              <Button className="bg-primary hover:bg-primary/90">
                Continue Shopping
              </Button>
            </Link>
          </div>
        </div>
        <Footer />
      </main>
    )
  }

  // Modern full-screen verification loader: shown immediately after modal closes while confirming with bank
  if (isVerifyingPayment && !orderPlaced) {
    return (
      <main role="status" aria-live="polite" className="fixed inset-0 z-[9999] flex flex-col overflow-auto bg-background">
        <div
          className="flex-1 flex items-center justify-center px-4 py-8 md:px-8"
        >
          <div className="text-center px-6 py-12 max-w-md w-full bg-card rounded-2xl border border-primary/20 shadow-xl animate-in fade-in zoom-in-95 duration-300">
            <div className="relative w-20 h-20 mx-auto mb-6 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-primary/20 animate-ping opacity-60" />
              <div className="absolute inset-0 rounded-full border-4 border-t-primary border-r-transparent border-b-primary/40 border-l-transparent animate-spin" />
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <ShieldCheck className="w-6 h-6 animate-pulse" />
              </div>
            </div>

            <h2 className="font-serif text-2xl font-bold mb-2 tracking-tight text-foreground">
              Confirming Your Payment
            </h2>
            <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
              We're securely confirming your transaction with the bank and preparing your order. Please do not refresh.
            </p>

            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/5 border border-primary/15 text-xs text-primary font-medium">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Secured by Razorpay &bull; Finalizing Order</span>
            </div>
          </div>
        </div>
      </main>
    )
  }

  if (orderPlaced) {
    const isCod = (authoritativeOrder?.payment?.method || formData.paymentMethod) === "cod"

    // CRITICAL FIX (ISSUE 4): Missing data MUST NOT mean zero!
    // Zero-payable is true ONLY when the backend explicitly supplied a valid zero total or isZeroPayable flag.
    const hasAuthoritativeTotal =
      authoritativeOrder?.pricing?.total !== undefined &&
      authoritativeOrder?.pricing?.total !== null

    const isZeroPayable =
      authoritativeOrder?.isZeroPayable === true ||
      (hasAuthoritativeTotal && !isCod && Number(authoritativeOrder.pricing.total) === 0)

    const paymentDisplay = resolvePaymentDisplay(
      authoritativeOrder || {
        payment: { method: formData.paymentMethod, status: isCod ? "pending" : "paid" },
        pricing: { total: hasAuthoritativeTotal ? Number(authoritativeOrder.pricing.total) : undefined },
        isZeroPayable,
      }
    )

    const successBadge = isCod
      ? "Order Placed — Pay on Delivery"
      : isZeroPayable
      ? "Order Confirmed — No Payment Due"
      : "Payment Successful"
    const successHeading = isCod ? "Order Placed Successfully!" : "Congratulations!"
    const successDescription = isCod
      ? "Your Cash on Delivery order has been received and will be verified for dispatch. A confirmation email has been queued to"
      : isZeroPayable
      ? "Your order has been confirmed without any payment charge. A confirmation email has been queued to"
      : "Your payment was confirmed and your order has been placed successfully. A confirmation email has been queued to"
    const paymentMethodDisplay = isCod
      ? "Cash on Delivery"
      : isZeroPayable
      ? "Settled (Fully covered by coupon)"
      : paymentDisplay.combinedDisplay

    return (
      <main className="min-h-screen flex flex-col">
        <Header />
        <div 
          className="flex-1 flex items-center justify-center px-4 md:px-8 pb-16"
          style={{ paddingTop: 'calc(var(--header-offset) + 2rem)' }}
        >
          <div className="text-center px-6 py-10 max-w-md w-full bg-card rounded-2xl border border-border/80 shadow-md animate-in fade-in zoom-in-95 duration-500">
            <div className="w-20 h-20 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Check className="w-10 h-10 text-emerald-600" />
            </div>
            <span className="text-xs font-bold tracking-widest uppercase text-primary/80 mb-1 inline-block">{successBadge}</span>
            <h1 className="font-serif text-3xl font-bold mb-3">{successHeading}</h1>
            <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
              {successDescription}{" "}
              <span className="font-semibold text-foreground">
                {user?.email || formData.email || "your email"}
              </span>.
            </p>
            <div className="bg-muted/50 rounded-xl p-5 mb-6 text-left space-y-3 border border-border/80">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Order ID</span>
                <span className="font-semibold font-mono">#{authoritativeOrder?.orderId || placedOrderId || "Processing..."}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Payment Method</span>
                <span className="font-medium">
                  {paymentMethodDisplay}
                </span>
              </div>
              {authoritativeOrder?.pricing?.total !== undefined && (
                <div className="flex justify-between text-sm pt-2 border-t border-border/60">
                  <span className="text-muted-foreground font-medium">Total Amount</span>
                  <span className="font-bold text-base text-primary">₹{Number(authoritativeOrder.pricing.total).toLocaleString('en-IN')}</span>
                </div>
              )}
            </div>
            {!isAuthenticated && (
              <p className="mb-4 text-sm text-muted-foreground">
                Track this order with your order number and checkout email. No sign-in needed.
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
              <Link href={`/track-order?orderId=${encodeURIComponent(authoritativeOrder?.orderId || placedOrderId || "")}`} className="w-full sm:w-auto">
                <Button variant="outline" className="border-primary text-primary hover:bg-primary/10 w-full sm:w-auto h-11">
                  Track This Order
                </Button>
              </Link>
              <Link href="/collections" className="w-full sm:w-auto">
                <Button className="bg-primary hover:bg-primary/90 w-full sm:w-auto h-11 font-medium">
                  Continue Shopping
                </Button>
              </Link>
            </div>
          </div>
        </div>
        <Footer />
      </main>
    )
  }

  if (paymentPending) {
    const isResumable =
      pendingOrder?.outcome === "awaiting_payment" ||
      (Boolean(pendingOrder?.razorpayOrderId) && pendingOrder?.paymentStatus !== "paid")

    return (
      <main className="min-h-screen flex flex-col">
        <Header />
        <div
          className="flex-1 flex items-center justify-center px-4 md:px-8 pb-16"
          style={{ paddingTop: 'calc(var(--header-offset) + 2rem)' }}
        >
          <div className="text-center px-4 max-w-md">
            <div className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-6">
              {isResumingPayment || isCheckingPending ? (
                <Loader2 className="w-10 h-10 text-amber-600 animate-spin" />
              ) : (
                <CreditCard className="w-10 h-10 text-amber-600" />
              )}
            </div>
            <h1 className="font-serif text-3xl mb-4">
              {isResumable ? "Complete Your Payment" : "Confirming your payment"}
            </h1>
            <p className="text-muted-foreground mb-4">
              {isResumable
                ? "Your order has been initiated. Tap 'Resume Payment' to open the secure payment gateway and complete your order."
                : "We have received your order but are still waiting for the payment gateway to confirm it. If money was deducted, it will be reconciled automatically — there is nothing you need to do."}
            </p>
            <div className="bg-muted/50 rounded-lg p-6 mb-8 text-left space-y-3 border border-border">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Order ID</span>
                <span className="font-medium">#{pendingOrderId || "Processing..."}</span>
              </div>
              {pendingOrder?.amount && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount</span>
                  <span className="font-medium">₹{(pendingOrder.amount / 100).toLocaleString("en-IN")}</span>
                </div>
              )}
            </div>
            <div className="flex flex-col gap-3 justify-center items-center w-full">
              {isResumable && (
                <Button
                  className="bg-primary hover:bg-primary/90 w-full flex items-center justify-center gap-2"
                  onClick={resumePendingPayment}
                  disabled={isResumingPayment || isCheckingPending}
                >
                  {isResumingPayment ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Opening Gateway...
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      Resume Payment
                    </>
                  )}
                </Button>
              )}
              <div className="flex flex-col sm:flex-row gap-3 w-full">
                <Button
                  variant="outline"
                  className="border-primary text-primary hover:bg-primary/10 w-full sm:flex-1"
                  onClick={recheckPending}
                  disabled={isCheckingPending || isResumingPayment}
                >
                  {isCheckingPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Checking...
                    </>
                  ) : (
                    "Re-check Payment"
                  )}
                </Button>
                <Link
                  href={`/track-order?orderId=${encodeURIComponent(pendingOrderId)}`}
                  className="w-full sm:flex-1"
                >
                  <Button variant="outline" className="w-full" disabled={isCheckingPending || isResumingPayment}>
                    Check Status
                  </Button>
                </Link>
              </div>
              <div className="pt-2 flex flex-col gap-2 w-full">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-destructive/30 text-destructive hover:bg-destructive/10 text-xs w-full"
                  onClick={handleCancelOrderAndReset}
                  disabled={isResumingPayment || isCheckingPending || isAbandoningOrder}
                >
                  {isAbandoningOrder ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />
                      Cancelling Unpaid Order & Restoring Stock...
                    </>
                  ) : (
                    "Cancel Unpaid Order & Reset"
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-foreground text-xs w-full"
                  onClick={handleLeavePendingAndStartFresh}
                  disabled={isResumingPayment || isCheckingPending || isAbandoningOrder}
                >
                  Leave Pending & Start Fresh
                </Button>
              </div>
            </div>
          </div>
        </div>
        <Footer />
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-background">
      <Header />

      <div style={{ paddingTop: 'calc(var(--header-offset) + 2rem)' }}>
        <section className="pb-8 lg:pb-12 px-4 sm:px-6 lg:px-8">
          <div className="max-w-[1200px] mx-auto">
            {/* Back Link */}
            <Link
              href="/cart"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Cart
            </Link>

            <div className="grid lg:grid-cols-2 gap-12">
              {/* Checkout Form */}
              <div className="order-2 lg:order-1">
                <h1 className="font-serif text-3xl mb-8">Checkout</h1>

                {/* Progress Steps */}
                <div className="flex items-center gap-4 mb-8">
                  <div className={`flex items-center gap-2 ${step >= 1 ? "text-primary" : "text-muted-foreground"}`}>
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm ${step >= 1 ? "bg-primary text-primary-foreground" : "bg-muted"
                      }`}>1</span>
                    <span className="text-sm font-medium">Information</span>
                  </div>
                  <div className="flex-1 h-px bg-border" />
                  <div className={`flex items-center gap-2 ${step >= 2 ? "text-primary" : "text-muted-foreground"}`}>
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm ${step >= 2 ? "bg-primary text-primary-foreground" : "bg-muted"
                      }`}>2</span>
                    <span className="text-sm font-medium">Payment</span>
                  </div>
                </div>

                <form onSubmit={handlePlaceOrder}>
                  {step === 1 && (
                    <div className="space-y-6">
                      <p className="text-xs text-muted-foreground">Fields marked with <span className="text-red-500">*</span> are required.</p>

                      {/* Contact */}
                      <div>
                        <h2 className="font-medium text-lg mb-4">Contact Information</h2>
                        <label className="block text-xs font-medium mb-1.5">Email address <span className="text-red-500">*</span></label>
                        <input
                          type="email"
                          name="email"
                          placeholder="you@example.com"
                          value={formData.email}
                          onChange={handleInputChange}
                          required
                          className={`w-full px-4 py-3 border bg-background text-sm ${formErrors.email ? 'border-red-500' : 'border-border'}`}
                        />
                        {formErrors.email && (
                          <p className="text-xs text-red-500 mt-1">{formErrors.email}</p>
                        )}
                      </div>

                      {/* Shipping Address */}
                      <div>
                        <h2 className="font-medium text-lg mb-4">Shipping Address</h2>
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-medium mb-1.5">First name <span className="text-red-500">*</span></label>
                              <input
                                type="text"
                                name="firstName"
                                placeholder="e.g. Riya"
                                value={formData.firstName}
                                onChange={handleInputChange}
                                required
                                className={`w-full px-4 py-3 border bg-background text-sm ${formErrors.firstName ? 'border-red-500' : 'border-border'}`}
                              />
                              {formErrors.firstName && (
                                <p className="text-xs text-red-500 mt-1">{formErrors.firstName}</p>
                              )}
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1.5">Last name <span className="text-muted-foreground font-normal">(optional)</span></label>
                              <input
                                type="text"
                                name="lastName"
                                placeholder="e.g. Sharma"
                                value={formData.lastName}
                                onChange={handleInputChange}
                                className={`w-full px-4 py-3 border bg-background text-sm ${formErrors.lastName ? 'border-red-500' : 'border-border'}`}
                              />
                              {formErrors.lastName && (
                                <p className="text-xs text-red-500 mt-1">{formErrors.lastName}</p>
                              )}
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1.5">Address <span className="text-red-500">*</span></label>
                            <input
                              type="text"
                              name="address"
                              placeholder="House no, building, street, area"
                              value={formData.address}
                              onChange={handleInputChange}
                              required
                              className={`w-full px-4 py-3 border bg-background text-sm ${formErrors.address ? 'border-red-500' : 'border-border'}`}
                            />
                            {formErrors.address && (
                              <p className="text-xs text-red-500 mt-1">{formErrors.address}</p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1.5">Landmark <span className="text-muted-foreground font-normal">(optional)</span></label>
                            <input
                              type="text"
                              name="landmark"
                              placeholder="Nearest landmark"
                              value={formData.landmark}
                              onChange={handleInputChange}
                              className="w-full px-4 py-3 border border-border bg-background text-sm"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-medium mb-1.5">City <span className="text-red-500">*</span></label>
                              <input
                                type="text"
                                name="city"
                                placeholder="City"
                                value={formData.city}
                                onChange={handleInputChange}
                                required
                                className={`w-full px-4 py-3 border bg-background text-sm ${formErrors.city ? 'border-red-500' : 'border-border'}`}
                              />
                              {formErrors.city && (
                                <p className="text-xs text-red-500 mt-1">{formErrors.city}</p>
                              )}
                            </div>
                            <div ref={stateDropdownRef} className="relative">
                              <label className="block text-xs font-medium mb-1.5">State <span className="text-red-500">*</span></label>
                              <button
                                type="button"
                                onClick={() => { setStateDropdownOpen(!stateDropdownOpen); setStateSearch(""); }}
                                className={`w-full px-4 py-3 border border-border bg-background text-sm text-left flex items-center justify-between gap-2 transition-colors ${stateDropdownOpen ? 'border-primary' : ''
                                  }`}
                              >
                                <span className={formData.state ? 'text-foreground' : 'text-muted-foreground'}>
                                  {selectedStateLabel || 'Select State'}
                                </span>
                                <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform duration-200 ${stateDropdownOpen ? 'rotate-180' : ''
                                  }`} />
                              </button>
                              {stateDropdownOpen && (
                                <div className="absolute top-full left-0 right-0 mt-1 bg-background border border-border rounded-md shadow-lg z-20 max-h-[280px] flex flex-col" onWheel={(e) => e.stopPropagation()}>
                                  <div className="p-2 border-b border-border">
                                    <div className="relative">
                                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                      <input
                                        type="text"
                                        placeholder="Search state..."
                                        value={stateSearch}
                                        onChange={(e) => setStateSearch(e.target.value)}
                                        className="w-full pl-8 pr-3 py-2 text-sm bg-muted/50 border border-border rounded focus:outline-none focus:border-primary"
                                        autoFocus
                                      />
                                    </div>
                                  </div>
                                  <div className="overflow-y-auto overscroll-contain">
                                    {filteredStates.length > 0 && (
                                      <div>
                                        <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider bg-muted/30">States</div>
                                        {filteredStates.map((state) => (
                                          <button
                                            key={state.value}
                                            type="button"
                                            onClick={() => {
                                              setFormData({ ...formData, state: state.value })
                                              setStateDropdownOpen(false)
                                              setStateSearch("")
                                            }}
                                            className={`w-full px-3 py-2.5 text-sm text-left hover:bg-primary/10 transition-colors flex items-center justify-between ${formData.state === state.value ? 'bg-primary/5 text-primary font-medium' : ''
                                              }`}
                                          >
                                            {state.label}
                                            {formData.state === state.value && <Check className="w-3.5 h-3.5 text-primary" />}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                    {filteredUTs.length > 0 && (
                                      <div>
                                        <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider bg-muted/30">Union Territories</div>
                                        {filteredUTs.map((ut) => (
                                          <button
                                            key={ut.value}
                                            type="button"
                                            onClick={() => {
                                              setFormData({ ...formData, state: ut.value })
                                              setStateDropdownOpen(false)
                                              setStateSearch("")
                                            }}
                                            className={`w-full px-3 py-2.5 text-sm text-left hover:bg-primary/10 transition-colors flex items-center justify-between ${formData.state === ut.value ? 'bg-primary/5 text-primary font-medium' : ''
                                              }`}
                                          >
                                            {ut.label}
                                            {formData.state === ut.value && <Check className="w-3.5 h-3.5 text-primary" />}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                    {filteredStates.length === 0 && filteredUTs.length === 0 && (
                                      <div className="px-3 py-4 text-sm text-muted-foreground text-center">No results found</div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-medium mb-1.5">PIN Code <span className="text-red-500">*</span></label>
                              <div className="relative">
                                <input
                                  type="text"
                                  name="pincode"
                                  placeholder="6-digit PIN"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  maxLength={6}
                                  value={formData.pincode}
                                  onChange={handleInputChange}
                                  onKeyDown={(e) => {
                                    if (!/[0-9]/.test(e.key) && !['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) && !e.ctrlKey && !e.metaKey) {
                                      e.preventDefault()
                                    }
                                  }}
                                  required
                                  className={`w-full px-4 py-3 border bg-background text-sm ${formErrors.pincode ? 'border-red-500' : 'border-border'
                                    }`}
                                />
                                {isFetchingPincode && (
                                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                    <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                                  </div>
                                )}
                              </div>
                              {deliveryHint && <p role="status" className="mt-1 text-xs text-muted-foreground">{deliveryHint}</p>}
                              {formErrors.pincode && (
                                <p className="text-xs text-red-500 mt-1">{formErrors.pincode}</p>
                              )}
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1.5">Phone number <span className="text-red-500">*</span></label>
                              <input
                                type="tel"
                                name="phone"
                                placeholder="10-digit mobile number"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                maxLength={10}
                                value={formData.phone}
                                onChange={handleInputChange}
                                onKeyDown={(e) => {
                                  if (!/[0-9]/.test(e.key) && !['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) && !e.ctrlKey && !e.metaKey) {
                                    e.preventDefault()
                                  }
                                }}
                                required
                                className={`w-full px-4 py-3 border bg-background text-sm ${formErrors.phone ? 'border-red-500' : 'border-border'
                                  }`}
                              />
                              {formErrors.phone && (
                                <p className="text-xs text-red-500 mt-1">{formErrors.phone}</p>
                              )}
                            </div>
                          </div>
                          {formErrors.state && (
                            <p className="text-xs text-red-500 -mt-2">{formErrors.state}</p>
                          )}
                        </div>
                      </div>

                      <Button
                        type="button"
                        className="w-full bg-primary hover:bg-primary/90 py-6"
                        onClick={validateAndContinue}
                      >
                        Continue to Payment
                      </Button>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-6">
                      {/* Coupon Code Section */}
                      <div>
                        <h2 className="font-medium text-lg mb-4">Coupon Code</h2>

                        {appliedCoupon ? (
                          <div className="flex items-center justify-between p-4 bg-primary/10 border border-primary/20 rounded">
                            <div className="flex items-center gap-2">
                              <Tag className="w-5 h-5 text-primary" />
                              <span className="font-medium text-primary">{appliedCoupon.code}</span>
                              <span className="text-sm text-primary/70">
                                (₹{appliedCoupon.discountAmount.toLocaleString('en-IN')} off)
                              </span>
                            </div>
                            <button
                              onClick={handleRemoveCoupon}
                              className="text-primary hover:text-primary/70 transition-colors p-1"
                            >
                              <X className="w-5 h-5" />
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="flex gap-3">
                              <input
                                type="text"
                                placeholder="Enter coupon code"
                                value={couponCode}
                                onChange={(e) => setCouponCode(e.target.value)}
                                className="flex-1 px-4 py-3 border border-border bg-background text-sm"
                                onKeyPress={(e) => e.key === 'Enter' && handleApplyCoupon()}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                onClick={handleApplyCoupon}
                                disabled={applyingCoupon}
                                className="px-6 py-3"
                              >
                                {applyingCoupon ? "Applying..." : "Apply"}
                              </Button>
                            </div>
                            {couponError && (
                              <p className="text-sm text-red-500">{couponError}</p>
                            )}
                            <div className="text-sm text-muted-foreground">
                              Enter a promotional code to apply a discount.
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Payment Method */}
                      <div>
                        <h2 className="font-medium text-lg mb-4">Payment Method</h2>
                        <div className="space-y-3">
                          {/* 1. UPI */}
                          <label className={`flex flex-col gap-2 p-4 border cursor-pointer rounded-lg transition-all ${
                            formData.paymentMethod === "upi" ? "border-primary bg-primary/5 shadow-sm" : "border-border hover:bg-muted/50"
                          }`}>
                            <div className="flex items-center gap-4">
                              <input
                                type="radio"
                                name="paymentMethod"
                                value="upi"
                                checked={formData.paymentMethod === "upi"}
                                onChange={() => setFormData({ ...formData, paymentMethod: "upi" })}
                                className="w-4 h-4 accent-primary"
                              />
                              <Smartphone className="w-5 h-5 text-primary shrink-0" />
                              <div className="flex flex-col flex-1">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-sm sm:text-base">UPI (Instant Payment)</span>
                                  <span className="text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary px-2 py-0.5 rounded">Fastest</span>
                                </div>
                                <span className="text-xs text-muted-foreground mt-0.5">Google Pay, PhonePe, Paytm, BHIM, CRED & any UPI App</span>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5 ml-8 mt-1">
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">Google Pay</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">PhonePe</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">Paytm UPI</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">BHIM / CRED</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">Scan QR</span>
                            </div>
                          </label>

                          {/* 2. Wallets & NetBanking */}
                          <label className={`flex flex-col gap-2 p-4 border cursor-pointer rounded-lg transition-all ${
                            formData.paymentMethod === "wallet" ? "border-primary bg-primary/5 shadow-sm" : "border-border hover:bg-muted/50"
                          }`}>
                            <div className="flex items-center gap-4">
                              <input
                                type="radio"
                                name="paymentMethod"
                                value="wallet"
                                checked={formData.paymentMethod === "wallet"}
                                onChange={() => setFormData({ ...formData, paymentMethod: "wallet" })}
                                className="w-4 h-4 accent-primary"
                              />
                              <Wallet className="w-5 h-5 text-primary shrink-0" />
                              <div className="flex flex-col flex-1">
                                <span className="font-semibold text-sm sm:text-base">Wallets & NetBanking</span>
                                <span className="text-xs text-muted-foreground mt-0.5">Paytm Wallet, PhonePe, MobiKwik, Freecharge, Airtel Money & 50+ Banks</span>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5 ml-8 mt-1">
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">Paytm Wallet</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">PhonePe Wallet</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">MobiKwik</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">Freecharge</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">Airtel Money</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">50+ Banks</span>
                            </div>
                          </label>

                          {/* 3. Credit / Debit Cards */}
                          <label className={`flex flex-col gap-2 p-4 border cursor-pointer rounded-lg transition-all ${
                            formData.paymentMethod === "card" ? "border-primary bg-primary/5 shadow-sm" : "border-border hover:bg-muted/50"
                          }`}>
                            <div className="flex items-center gap-4">
                              <input
                                type="radio"
                                name="paymentMethod"
                                value="card"
                                checked={formData.paymentMethod === "card"}
                                onChange={() => setFormData({ ...formData, paymentMethod: "card" })}
                                className="w-4 h-4 accent-primary"
                              />
                              <CreditCard className="w-5 h-5 text-primary shrink-0" />
                              <div className="flex flex-col flex-1">
                                <span className="font-semibold text-sm sm:text-base">Credit / Debit Card</span>
                                <span className="text-xs text-muted-foreground mt-0.5">Visa, MasterCard, RuPay, Maestro</span>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5 ml-8 mt-1">
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">Visa</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">MasterCard</span>
                              <span className="text-[11px] font-medium bg-secondary px-2 py-0.5 rounded text-secondary-foreground">RuPay</span>
                            </div>
                          </label>

                          {/* 4. Cash on Delivery */}
                          <label className={`flex flex-col gap-2 p-4 border cursor-pointer rounded-lg transition-all ${
                            formData.paymentMethod === "cod" ? "border-primary bg-primary/5 shadow-sm" : "border-border hover:bg-muted/50"
                          }`}>
                            <div className="flex items-center gap-4">
                              <input
                                type="radio"
                                name="paymentMethod"
                                value="cod"
                                checked={formData.paymentMethod === "cod"}
                                onChange={() => setFormData({ ...formData, paymentMethod: "cod" })}
                                className="w-4 h-4 accent-primary"
                              />
                              <Truck className="w-5 h-5 text-primary shrink-0" />
                              <div className="flex flex-col flex-1">
                                <span className="font-semibold text-sm sm:text-base">Cash on Delivery</span>
                                <span className="text-xs text-muted-foreground mt-0.5">Pay in cash when you receive your order</span>
                              </div>
                            </div>
                          </label>
                        </div>
                      </div>

                      <div className="flex gap-4">
                        <Button
                          type="button"
                          variant="outline"
                          className="flex-1 py-6 bg-transparent"
                          onClick={() => setStep(1)}
                        >
                          Back
                        </Button>
                        <Button
                          type="submit"
                          className="flex-1 bg-primary hover:bg-primary/90 py-6 text-primary-foreground font-medium flex items-center justify-center gap-2"
                          disabled={isPlacingOrder}
                        >
                          {isPlacingOrder
                            ? "Processing..."
                            : formData.paymentMethod === "cod"
                            ? "Place Order (COD)"
                            : formData.paymentMethod === "upi"
                            ? `Pay ₹${totalPrice.toLocaleString("en-IN")} via UPI`
                            : formData.paymentMethod === "wallet"
                            ? `Pay ₹${totalPrice.toLocaleString("en-IN")} via Wallet / NetBanking`
                            : `Pay ₹${totalPrice.toLocaleString("en-IN")} with Card`}
                        </Button>
                      </div>
                    </div>
                  )}
                </form>

                {/* Trust Badges */}
                <div className="flex items-center justify-center gap-6 mt-8 pt-8 border-t border-border">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <ShieldCheck className="w-5 h-5" />
                    Secure Checkout
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Truck className="w-5 h-5" />
                    Free Shipping
                  </div>
                </div>
              </div>

              {/* Order Summary */}
              <div className="lg:pl-12 lg:border-l border-border order-1 lg:order-2">
                <h2 className="font-serif text-2xl mb-6">Order Summary</h2>

                {/* Items */}
                <div className="space-y-4 mb-6 max-h-[300px] overflow-y-auto">
                  {items.map((item) => (
                    <CheckoutProductMedia
                      key={item.product.id}
                      product={item.product}
                      quantity={item.quantity}
                    />
                  ))}
                </div>

                {/* Totals */}
                <div className="space-y-3 pt-6 border-t border-border">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>₹{totalPrice.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Shipping</span>
                    <span className={shipping === 0 ? "text-primary" : ""}>
                      {shipping === 0 ? "Free" : `₹${shipping}`}
                    </span>
                  </div>
                  {appliedCoupon && discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Discount ({appliedCoupon.code})</span>
                      <span className="text-primary">-₹{discount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-lg font-semibold pt-3 border-t border-border">
                    <span>Total</span>
                    <span>₹{total.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <Footer />
    </main>
  )
}
