"use client"

import Link from "next/link"
import { useHomeVideo } from "@/lib/useHomeVideo"
import { Heart, ShoppingBag, Play, Pause } from "lucide-react"
import { useAddToCart } from "@/context/cart-context"
import { useWishlist } from "@/context/wishlist-context"
import { useInView } from "react-intersection-observer"
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-utils"
import { resolveMediaUrl } from "@/lib/media"

interface VideoCardProps {
  product: any
}

export default function VideoCard({ product }: VideoCardProps) {
  const addToCart = useAddToCart()
  const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist()
  
  const price = product.price
  const originalPrice = product.originalPrice || price
  const discount = Math.round(((originalPrice - price) / originalPrice) * 100)
  const isWishlisted = isInWishlist(product.id)
  const videoSrc = product.videos?.[0] ? optimizeCloudinaryUrl(product.videos[0], 'video') : ""

  const { videoRef, isPlaying, togglePlay } = useHomeVideo(videoSrc)
  const { ref: posterRef, inView: near } = useInView({ rootMargin: "150px", triggerOnce: true })

  const handleWishlistClick = () => {
    if (isWishlisted) {
      removeFromWishlist(product.id)
    } else {
      addToWishlist(product)
    }
  }

  if (!videoSrc) return null

  return (
    <div className="group relative w-full block">
      <div className="relative w-full mb-4" ref={posterRef}>
        <div className="aspect-[3/4] overflow-hidden bg-black rounded-sm relative">
          <Link href={`/product/${product.slug}`} className="absolute inset-0 z-0" aria-label={`View ${product.name}`}>
            <span className="sr-only">View {product.name}</span>
          </Link>
            <video
              ref={videoRef}
              poster={!near ? undefined : product.image ? resolveMediaUrl(product.image) : (product.images?.[0] ? resolveMediaUrl(product.images[0]) : undefined)}
              loop
              muted
              playsInline
              preload="none"
              disablePictureInPicture
              disableRemotePlayback
              className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105 pointer-events-none"
            />

          {/* Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

          {/* Badges */}
          <div className="absolute bottom-2 left-2 md:bottom-3 md:left-3 flex flex-col gap-1 z-10 max-w-[calc(100%-2rem)] md:max-w-[calc(100%-3rem)] group-hover:-translate-y-10 md:group-hover:-translate-y-16 transition-transform duration-500 pointer-events-none">
            {discount > 0 && (
              <span className="bg-primary text-primary-foreground text-[10px] md:text-xs px-1.5 py-0.5 md:px-2 md:py-1 font-medium rounded-sm whitespace-nowrap inline-block">
                {discount}% OFF
              </span>
            )}
            <span className="bg-background/90 text-foreground text-[10px] md:text-xs px-1.5 py-0.5 md:px-2 md:py-1 font-medium rounded-sm whitespace-nowrap inline-block">
              {product.category}
            </span>
          </div>

          {/* Play/Pause Button */}
          <button type="button" aria-label={isPlaying ? "Pause video" : "Play video"}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              togglePlay()
            }}
            className="absolute top-1 right-8 md:top-2 md:right-12 p-1.5 md:p-2 bg-background/90 hover:bg-background rounded-full transition-colors z-10 cursor-pointer"
            suppressHydrationWarning
          >
            {isPlaying ? (
              <Pause className="w-3 h-3 md:w-4 md:h-4" />
            ) : (
              <Play className="w-3 h-3 md:w-4 md:h-4" />
            )}
          </button>

          {/* Quick Actions */}
          <div className="absolute top-1 right-1 md:top-2 md:right-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10">
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                handleWishlistClick()
              }}
              className={`p-1.5 md:p-2 bg-background/90 hover:bg-background rounded-full transition-colors shadow-sm cursor-pointer ${isWishlisted ? 'text-primary' : ''
                }`}
              aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
              suppressHydrationWarning
            >
              <Heart className={`w-3 h-3 md:w-4 md:h-4 ${isWishlisted ? 'fill-primary' : ''}`} />
            </button>
          </div>

          {/* Add to Cart Button */}
          <div className="absolute bottom-0 left-0 right-0 p-2 md:p-3 translate-y-full group-hover:translate-y-0 transition-transform duration-500 z-10">
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                addToCart(product)
              }}
              className="w-full bg-background/95 hover:bg-white py-2 md:py-4 px-2 md:px-4 flex items-center justify-center gap-1 md:gap-2 text-[10px] md:text-sm btn-premium text-foreground border border-foreground/5 cursor-pointer"
              suppressHydrationWarning
            >
              <ShoppingBag className="w-3 h-3 md:w-4 md:h-4" />
              <span className="hidden sm:inline">Add to Cart</span>
              <span className="sm:hidden">Add</span>
            </button>
          </div>

          {/* Click to View Overlay */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
            <div className="bg-background/95 text-foreground px-4 py-2 rounded-full text-sm font-medium shadow-lg">
              View Details
            </div>
          </div>
        </div>
      </div>

      <div className="block">
        <Link href={`/product/${product.slug}`} className="block group-hover:text-primary transition-colors">
          <h3 className="font-medium text-xs md:text-sm leading-tight mb-1 md:mb-2 line-clamp-2">
            {product.name}
          </h3>
        </Link>
        <div className="flex items-center gap-1 md:gap-2 flex-wrap">
          <span className="font-semibold text-xs md:text-sm">₹{price.toLocaleString('en-IN')}</span>
          {discount > 0 && (
            <span className="text-[10px] md:text-sm text-muted-foreground line-through">
              ₹{originalPrice.toLocaleString('en-IN')}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
