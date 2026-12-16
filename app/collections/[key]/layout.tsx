import { pageSeo } from "@/lib/site"

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const label = key.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())
  return pageSeo("/collections/" + encodeURIComponent(key), label + " | Handloomer")
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
