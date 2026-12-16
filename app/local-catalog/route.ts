import { STORE_ID } from "@/lib/api"

// Public catalog only. No session headers, cookies or user-selected backend paths.
export async function GET(request: Request) {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL
  if (process.env.NODE_ENV !== "development" || !base) {
    return new Response(null, { status: 404 })
  }
  if (request.headers.get("X-Store-Id") !== STORE_ID) {
    return Response.json({ message: "Incorrect store" }, { status: 400 })
  }

  const url = new URL("/api/product/allproducts", base)
  url.search = new URL(request.url).search
  const upstream = await fetch(url, {
    headers: { "X-Store-Id": STORE_ID, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  }).catch(() => null)
  if (!upstream || upstream.headers.get("X-Store-Id") !== STORE_ID ||
      !upstream.headers.get("Content-Type")?.includes("application/json")) {
    return Response.json({ message: "Catalog unavailable" }, { status: 502 })
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "Content-Type": "application/json", "X-Store-Id": STORE_ID, "Cache-Control": "no-store" },
  })
}
