import { notFound } from "next/navigation"

export const metadata = { robots: { index: false, follow: false } }

export default async function DevelopmentPage() {
  if (process.env.NODE_ENV !== "development") notFound()
  const { default: Demo } = await import("./development")
  return <Demo />
}
