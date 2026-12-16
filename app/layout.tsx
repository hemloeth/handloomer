import React from "react"
import { Montserrat, Cormorant_Garamond, Dancing_Script } from "next/font/google"
import type { Metadata } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { CartProvider } from "@/context/cart-context"
import { WishlistProvider } from "@/context/wishlist-context"
import { AuthProvider } from "@/context/auth-context"
import { CartSidebar } from "@/components/cart/cart-sidebar"
import { CartToast } from "@/components/cart/cart-toast"
import WhatsAppFloat from "@/components/common/whatsapp-float"
import { ClientOnly } from "@/components/common/client-only"
import { ProductProvider } from "@/context/product-context"
import { Toaster } from "sonner"
import './globals.css'

import { site } from "@/lib/site"
import { JsonLd } from "@/components/common/json-ld"

export const metadata: Metadata = {
  metadataBase: new URL(site.origin),
  alternates: { canonical: "./" },
  openGraph: { url: "./", siteName: site.brand, type: "website", locale: "en_IN", images: [site.logo] },
  twitter: { card: "summary", images: [site.logo] },
  title: 'The Handloomer | Authentic Handcrafted Pure Linen Sarees',
  description: 'Discover the exquisite collection of authentic handwoven pure linen and handloom sarees. Handcrafted elegance for the modern woman by The Handloomer.',
  icons: {
    icon: '/faveicon.jpg',
    apple: '/faveicon.jpg',
  },
}

// Serve fonts from the same origin and let the visible text select the faces.
const sans = Montserrat({ subsets: ["latin"], variable: "--face-sans", preload: false, display: "swap" })
const serif = Cormorant_Garamond({
  subsets: ["latin"], style: ["normal", "italic"], variable: "--face-serif",
  preload: false, display: "swap",
})
const script = Dancing_Script({
  subsets: ["latin"], variable: "--face-script", preload: false, display: "swap",
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // Never block unrelated routes on a 100-product catalog fetch.
  // Provider seeds from an empty list and lazy-hydrates in background
  // (stale-while-revalidate, 30s). Homepage sections fetch their own data.
  const initialProducts: [] = []

  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${script.variable}`} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://pub-f54fad280ec34c659747cdd738e55b2d.r2.dev" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://pub-f54fad280ec34c659747cdd738e55b2d.r2.dev" />
      </head>
      <body className="font-sans antialiased" suppressHydrationWarning>
        <AuthProvider>
          <ProductProvider initialProducts={initialProducts}>
            <CartProvider>
              <WishlistProvider>
                {children}
                <ClientOnly>
                  <CartToast />
                  <CartSidebar />
                  <WhatsAppFloat />
                </ClientOnly>
              </WishlistProvider>
            </CartProvider>
          </ProductProvider>
        </AuthProvider>
        <JsonLd data={{ "@context": "https://schema.org", "@type": "Organization", name: site.brand, url: site.origin, logo: site.origin + site.logo }} />
        {process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production" && process.env.ENABLE_VERCEL_ANALYTICS === "true" && <Analytics />}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  )
}
