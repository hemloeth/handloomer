import { apiServerGet } from "@/lib/api"
import { pageSeo, site } from "@/lib/site"
import { notFound } from "next/navigation"

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!/^[a-f0-9]{24}$/i.test(slug)) notFound()
  const { blog } = await apiServerGet("/api/blog/" + slug, { cache: "no-store" }).catch(error => {
    if (error.status === 404) notFound()
    throw error
  })
  if (blog?._id !== slug.toLowerCase()) notFound()
  return pageSeo("/blog/" + blog._id, blog.title + " | Handloomer", site.description, blog.image || site.logo)
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
