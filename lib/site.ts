export const site = {
  origin: "https://handloomer.com",
  brand: "Handloomer",
  logo: "/logo.jpg",
  description: "Discover handcrafted sarees and explore traditional Indian weaves from Handloomer.",
}

export function pageSeo(path: string, title: string, description = site.description, image = site.logo) {
  const url = site.origin + path
  const images = [new URL(image || site.logo, site.origin).href]
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, images, siteName: site.brand, locale: "en_IN", type: "website" as const },
    twitter: { card: "summary_large_image" as const, title, description, images },
  }
}
