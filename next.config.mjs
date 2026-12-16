const canonicalOrigin = "https://handloomer.com"
for (const key of ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_BASE_URL"]) {
  const value = process.env[key]?.trim().replace(/\/+$/, "")
  if (value && value !== canonicalOrigin) throw new Error(key + " must match " + canonicalOrigin)
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Let the first document paint without waiting for separate CSS requests.
  experimental: { inlineCss: true },
  async headers() {
    const privatePages = ["account", "admin", "cart", "checkout", "orders", "search", "wishlist", "track-order", "reviews-demo", "star-test", "test-image"].map(path => ({
      source: "/" + path + "/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }))
    // Only bundled public artwork. Uploads and customer data keep their own policies.
    const artwork = ["/images/:path*", "/logo.jpg", "/linen-saree-logo.png"].map(source => ({
      source,
      headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }],
    }))
    return [...privatePages, ...artwork]
  },
  async rewrites() {
    const api = (process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL ||
      (process.env.NODE_ENV === 'production' ? '' : 'http://127.0.0.1:' + (process.env.NEXT_PUBLIC_API_PORT || '5000'))).replace(/\/+$/, '')
    if (!api) throw new Error('Handloomer API base URL is required')
    return [{ source: '/customer-session/api/:path*', destination: api + '/api/:path*' },
      { source: '/admin-session/api/:path*', destination: api + '/api/:path*' }]
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 390, 480, 640, 750, 828, 960, 1080],
    imageSizes: [16, 32, 64, 80, 96, 128, 160, 192, 256, 320],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'pub-f54fad280ec34c659747cdd738e55b2d.r2.dev',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
}

export default nextConfig