"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useEffect, useState } from "react"
import { fetchPaginatedProductsClient, type Product } from "@/lib/products"

const VideoCard = dynamic(() => import("./home-video-card"), {
  loading: () => <div aria-hidden="true" className="aspect-[9/16] rounded-sm bg-muted" />,
})

export function VideoSection() {
  const [productsToShow, setProductsToShow] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const fetchVideos = async () => {
      try {
        const { products } = await fetchPaginatedProductsClient({
          hasVideo: "true",
          limit: 12,
          sortBy: "newest",
        })
        if (!cancelled && products) {
          setProductsToShow(products)
        }
      } catch (err) {
        console.error("Failed to load video section products:", err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchVideos()
    return () => { cancelled = true }
  }, [])

  if (loading || productsToShow.length === 0) {
    return null
  }

  return (
    <section className="py-16 md:py-20 bg-gradient-to-br from-background to-secondary/30">
      <div className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-12">
          <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl font-light tracking-tight text-foreground mb-3">
            Experience Our Sarees
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto font-light">
            Watch our handcrafted collection in motion with these exclusive video showcases
          </p>
        </div>

        {/* Video Grid - 4 columns on desktop for exactly 3 rows of 4 videos */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-6">
          {productsToShow.map((product) => (
            <VideoCard
              key={product.id}
              product={product}
            />
          ))}
        </div>

        {/* Bottom CTA */}
        <div className="text-center mt-16">
          <div className="inline-flex items-center gap-4 mb-8">
            <div className="h-px w-16 bg-gradient-to-r from-transparent to-border" />
            <p className="text-sm text-muted-foreground tracking-wide">
              Discover more in our complete collection
            </p>
            <div className="h-px w-16 bg-gradient-to-l from-transparent to-border" />
          </div>
          <Link
            href="/video-collection"
            className="inline-flex items-center gap-2 bg-primary hover:bg-primary/95 text-primary-foreground px-12 py-4 rounded-none font-bold btn-premium shadow-lg group"
            suppressHydrationWarning
          >
            <div className="absolute inset-0 animate-shimmer opacity-20 pointer-events-none" />
            <span className="relative z-10">View All Video Collection</span>
            <svg className="w-5 h-5 relative z-10 group-hover:translate-x-2 transition-transform duration-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      </div>
    </section>
  )
}
