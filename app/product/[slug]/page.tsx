import { cache, Suspense } from "react"
import { Header } from "@/components/layout/header"
import { Footer } from "@/components/layout/footer"
import { ProductDetails } from "@/components/products/product-details"
import { ProductReviews } from "@/components/products/product-reviews"
import { JsonLd } from "@/components/common/json-ld"
import { DiscoveryFeed } from "@/components/products/discovery-feed"
import { RecentlyViewed } from "@/components/products/recently-viewed"
import { fetchProductBySlug, fetchPaginatedProducts } from "@/lib/products"
import type { Product } from "@/lib/products"
import { notFound } from "next/navigation"
import { resolveMediaUrl } from "@/lib/media"
import { site, pageSeo } from "@/lib/site"
import type { Metadata } from "next"

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface Props {
  params: Promise<{ slug: string }>
}

const getProduct = cache(fetchProductBySlug)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const product = await getProduct(slug)

  if (!product) {
    return {
      title: "Product Not Found | Handloomer"
    }
  }

  const image = product.image || product.images[0]
  return pageSeo("/product/" + encodeURIComponent(product.slug), product.name + " | Handloomer",
    product.description || site.description, image ? resolveMediaUrl(image) : site.logo)
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params

  const product = await getProduct(slug);

  if (!product) {
    notFound()
  }
  // Product core streams first; Related fetches behind Suspense so it
  // never blocks image/price/CTA rendering.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": product.name,
    "image": product.images.map(image => new URL(resolveMediaUrl(image), site.origin).href),
    "description": product.description,
    "sku": product.sku || product.id,
    "brand": {
      "@type": "Brand",
      "name": "Handloomer"
    },
    "offers": {
      "@type": "Offer",
      "url": site.origin + "/product/" + encodeURIComponent(product.slug),
      "priceCurrency": "INR",
      "price": product.price,
      "itemCondition": "https://schema.org/NewCondition",
      "availability": product.stock && product.stock > 0 
        ? "https://schema.org/InStock" 
        : "https://schema.org/OutOfStock"
    },
    ...(product.averageRating && product.totalReviews ? {
      "aggregateRating": {
        "@type": "AggregateRating",
        "ratingValue": product.averageRating,
        "reviewCount": product.totalReviews
      }
    } : {})
  }

  // Discovery replaces static related: first batch (8) is the Suspense
  // boundary; infinite batches append as user scrolls. Main product above
  // never waits for it.
  return (
    <main className="min-h-screen">
      <Header />
      <JsonLd data={jsonLd} />

      <div style={{ paddingTop: 'calc(var(--header-offset))' }}>
        <ProductDetails product={product} />

        {/* Reviews Section */}
        <div id="reviews">
          <ProductReviews productId={product.id} productName={product.name} />
        </div>

        <Suspense fallback={<div className="py-16 text-center text-muted-foreground">Loading more sarees…</div>}>
          <DiscoveryFeed productId={product.id} productSlug={product.slug} />
        </Suspense>

        <RecentlyViewed currentId={product.id} />
      </div>

      <Footer />
    </main>
  )

}

export async function generateStaticParams() {
  const { products } = await fetchPaginatedProducts({ limit: 50 })
  return (products || []).map((product) => ({
    slug: product.slug,
  }))
}
