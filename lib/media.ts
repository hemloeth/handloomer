import { API_BASE_URL } from "./api";

// Earlier marketing defaults refer to filenames no longer in the public bundle.
const bannerAliases = new Map([
    ["/images/celebrity-look.jpg", "/images/celebrity-linen-couture-banner.jpg"],
    ["/images/bridal-saree.jpg", "/images/festive-collection-hero.jpg"],
    ["/images/designer-saree.jpg", "/images/big-sale-banner.jpg"],
    ["/images/celebrity-collection.png", "/images/celebrity-star-banner.jpg"],
]);

/**
 * Resolves a media path (image or video) to a full URL.
 * Supports:
 * - Cloudinary URLs (starts with http)
 * - Local legacy paths (starts with /uploads)
 * - Placeholder fallback
 */
export function resolveMediaUrl(path: string | null | undefined, fallback = "/placeholder.svg"): string {
    if (!path) return fallback;
    const banner = bannerAliases.get(path);
    if (banner) return banner;

    // If it's already a full URL, a base64 data URL, or a local blob URL, return it
    if (path.startsWith("http") || path.startsWith("data:") || path.startsWith("blob:")) {
        return path;
    }

    // Check if it's a frontend public asset (avoid prepending API_BASE_URL)
    const frontendAssets = ["/images", "/placeholder", "/videos", "/icon", "/apple-icon", "/linen-saree-logo"];
    if (frontendAssets.some(prefix => path.startsWith(prefix))) {
        return path;
    }

    // If it's a local legacy path, prepend the backend base URL
    if (path.startsWith("/") || path.startsWith("uploads")) {
        const cleanPath = path.startsWith("/") ? path : `/${path}`;
        return `${API_BASE_URL}${cleanPath}`;
    }

    // If it's a relative path without leading slash, usually intended for the backend
    return `${API_BASE_URL}/${path}`;
}
