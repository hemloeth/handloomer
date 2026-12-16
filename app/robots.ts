import { site } from "@/lib/site"

export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin-session/", "/customer-session/", "/admin", "/account", "/checkout", "/orders", "/cart", "/wishlist", "/search", "/track-order"] },
    sitemap: site.origin + "/sitemap.xml",
  }
}
