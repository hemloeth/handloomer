"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import imageCompression from "browser-image-compression"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingSpinner } from "@/components/ui/loading-spinner"
import { Upload, X, Plus } from "lucide-react"
import { ProductPreviewCard } from "@/components/admin/product-preview-card"
import { SuccessModal } from "@/components/admin/success-modal"
import { Badge } from "@/components/ui/badge"
import { AddCategoryModal } from "@/components/admin/add-category-modal"
import { useCategory } from "@/context/category-context"
import { useProducts } from "@/context/product-context"
import { AdminToast, ToastItem } from "@/components/admin/admin-toast"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { resolveMediaUrl } from "@/lib/media"
import { API_BASE_URL, storefrontFetch } from "@/lib/api"

// No hardcoded categories

export default function AddProductPage() {
    const router = useRouter()
    const { addProduct, uploadVideo, loading } = useProducts()
    const [showSuccessModal, setShowSuccessModal] = useState(false)
    const [toasts, setToasts] = useState<ToastItem[]>([])
    
    const showToast = (title: string, message: string) => {
        const id = Date.now()
        setToasts((prev) => [...prev, { id, title, message }])
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id))
        }, 3000)
    }

    const dismissToast = (id: number) => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
    }
    const [lastAddedName, setLastAddedName] = useState("")
    const [mainImage, setMainImage] = useState<string | null>(null)
    const [mainImageFile, setMainImageFile] = useState<File | null>(null)
    const [galleryImages, setGalleryImages] = useState<string[]>([])
    const [galleryImageFiles, setGalleryImageFiles] = useState<File[]>([])
    const [isDraggingMain, setIsDraggingMain] = useState(false)
    const [isDraggingGallery, setIsDraggingGallery] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState(false)

    // Form State
    const [name, setName] = useState("")
    const [category, setCategory] = useState("")
    const [sku, setSku] = useState("")
    const [regularPrice, setRegularPrice] = useState("")
    const [price, setPrice] = useState("")
    const [stock, setStock] = useState("")
    const [shortDescription, setShortDescription] = useState("")
    const [tags, setTags] = useState("")
    const [videoUrl, setVideoUrl] = useState("")
    const [videoFile, setVideoFile] = useState<string | null>(null)
    const [videoFileRaw, setVideoFileRaw] = useState<File | null>(null)
    const [color, setColor] = useState("")
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
    const { categories: dbCategories } = useCategory()
    const [isOnSale, setIsOnSale] = useState(false)
    const [productCollection, setProductCollection] = useState("none")
    const [dbCollections, setDbCollections] = useState<any[]>([])

    // Fetch marketing collections
    useEffect(() => {
        const fetchCollections = async () => {
            try {
                const res = await storefrontFetch(`${API_BASE_URL}/api/marketing-collections`)
                const data = await res.json().catch(() => null)
                if (data && data.success) {
                    setDbCollections(data.data)
                }
            } catch (e) {
                console.warn("Failed to fetch collections inside add-product dashboard:", e)
            }
        }
        fetchCollections()
    }, [])

    // Specification State
    const [material, setMaterial] = useState("")
    const [sareeSize, setSareeSize] = useState("5.5 mtr")
    const [blouseSize, setBlouseSize] = useState("95 cm")
    const [washCare, setWashCare] = useState("Dry clean recommended")
    const [dispatch, setDispatch] = useState("2-3 days")
    const [disclaimer, setDisclaimer] = useState("Actual product color may differ slightly from the images due to lighting and display differences.")
    const [internationalNote, setInternationalNote] = useState("Custom duties")

    const handleMainImage = (files: FileList | File[]) => {
        const file = Array.from(files)[0]
        if (file && file.type.startsWith('image/')) {
            setMainImageFile(file)
            if (mainImage && mainImage.startsWith('blob:')) {
                URL.revokeObjectURL(mainImage)
            }
            setMainImage(URL.createObjectURL(file))
        }
    }

    const handleGalleryImages = (files: FileList | File[]) => {
        const filesToProcess = Array.from(files).filter(file => file.type.startsWith('image/'))
        const remainingSlots = 10 - galleryImages.length
        const limitedFiles = filesToProcess.slice(0, remainingSlots)

        const newPreviews = limitedFiles.map(file => URL.createObjectURL(file))
        
        setGalleryImageFiles(prev => [...prev, ...limitedFiles])
        setGalleryImages(prev => [...prev, ...newPreviews])
    }

    const removeGalleryImage = (index: number) => {
        if (galleryImages[index] && galleryImages[index].startsWith('blob:')) {
            URL.revokeObjectURL(galleryImages[index])
        }
        setGalleryImages(prev => prev.filter((_, i) => i !== index))
        setGalleryImageFiles(prev => prev.filter((_, i) => i !== index))
    }

    const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        setVideoFileRaw(file)
        if (videoFile && videoFile.startsWith('blob:')) {
            URL.revokeObjectURL(videoFile)
        }
        setVideoFile(URL.createObjectURL(file))
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!mainImageFile) {
            showToast("Main image required", "Please upload a main product image.")
            document.getElementById("main-image-upload")?.scrollIntoView({ behavior: "smooth", block: "center" })
            return
        }
        
        setIsSubmitting(true)
        setLastAddedName(name)

        try {
            const compressionOptions = {
                maxSizeMB: 2,
                maxWidthOrHeight: 1920,
                useWebWorker: true, // Use web workers for non-blocking UI
            };

            // Process main image and gallery images concurrently for maximum performance
            const [compressedMainImage, ...compressedGalleryImages] = await Promise.all([
                imageCompression(mainImageFile, compressionOptions),
                ...galleryImageFiles.map(file => imageCompression(file, compressionOptions))
            ]);

            const formData = new FormData()
            formData.append("name", name)
            formData.append("sku", sku)
            formData.append("category", category)
            formData.append("regularPrice", regularPrice)
            formData.append("price", price)
            formData.append("stock", stock)
            formData.append("shortDescription", shortDescription)
            formData.append("tags", tags)
            formData.append("videoUrl", videoUrl)
            formData.append("color", color)
            formData.append("material", material)
            formData.append("sareeSize", sareeSize)
            formData.append("blouseSize", blouseSize)
            formData.append("washCare", washCare)
            formData.append("dispatch", dispatch)
            formData.append("disclaimer", disclaimer)
            formData.append("internationalNote", internationalNote)
            formData.append("isOnSale", String(isOnSale))
            formData.append("productCollection", productCollection)
            formData.append("mainImage", compressedMainImage, compressedMainImage.name)
            compressedGalleryImages.forEach((file) => formData.append("galleryImages", file, file.name))

            if (videoFileRaw) {
                formData.append("videoFile", videoFileRaw)
            }

            const product = await addProduct(formData)

            // Clear all fields and revoke object URLs to free memory
            if (mainImage && mainImage.startsWith('blob:')) URL.revokeObjectURL(mainImage)
            galleryImages.forEach(img => {
                if (img && img.startsWith('blob:')) URL.revokeObjectURL(img)
            })
            if (videoFile && videoFile.startsWith('blob:')) URL.revokeObjectURL(videoFile)

            setMainImage(null)
            setMainImageFile(null)
            setGalleryImages([])
            setGalleryImageFiles([])
            setName("")
            setCategory("")
            setSku("")
            setRegularPrice("")
            setPrice("")
            setStock("")
            setShortDescription("")
            setTags("")
            setVideoUrl("")
            setVideoFile(null)
            setVideoFileRaw(null)
            setMaterial("")
            setSareeSize("5.5 mtr")
            setBlouseSize("95 cm")
            setWashCare("Dry clean recommended")
            setDispatch("2-3 days")
            setDisclaimer("Actual product color may differ slightly from the images due to lighting and display differences.")
            setInternationalNote("Custom duties")
            setColor("")
            setIsOnSale(false)
            setProductCollection("none")

            // Show Success Modal
            setShowSuccessModal(true)
        } catch (err: any) {
            console.error("Detailed error adding product:", err)
            let errorMsg = err instanceof Error ? err.message : String(err);
            // Clean up the 'ApiError: ' prefix if present for a cleaner UI
            if (errorMsg.startsWith("ApiError: ")) {
                errorMsg = errorMsg.replace("ApiError: ", "");
            }
            showToast("Failed to Add Product", errorMsg);
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <div className="-m-4 md:-m-6">
            <AdminToast toasts={toasts} onDismiss={dismissToast} />
            <SuccessModal
                isOpen={showSuccessModal}
                onClose={() => setShowSuccessModal(false)}
                productName={lastAddedName}
            />
            <AddCategoryModal
                isOpen={isCategoryModalOpen}
                onClose={() => setIsCategoryModalOpen(false)}
                onSuccess={(newCat) => {
                    setCategory(newCat)
                }}
            />

            {/* Header Area */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 md:p-6 border-b bg-background shrink-0">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight font-serif text-primary">Add Product</h2>
                    <p className="text-xs text-muted-foreground">Create a new product in your catalog.</p>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex flex-col xl:flex-row">
                {/* Form Section */}
                <div className="flex-1 p-4 md:p-6 bg-muted/5">
                    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl mx-auto">
                        <div className="bg-card p-6 rounded-xl border shadow-sm space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Main Image Section */}
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs font-bold text-primary">Main Display Image</Label>
                                        <Badge variant="default" className="bg-primary/90 text-[10px] py-0 h-5 px-2">PRIMARY</Badge>
                                    </div>
                                    <label
                                        htmlFor="main-image-upload"
                                        className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all duration-200 relative aspect-[4/5] ${isDraggingMain ? "border-primary bg-primary/10 ring-4 ring-primary/10" : "border-primary/20 bg-primary/5 hover:border-primary hover:bg-primary/[0.08]"}`}
                                        onDragOver={(e) => { e.preventDefault(); setIsDraggingMain(true); }}
                                        onDragLeave={() => setIsDraggingMain(false)}
                                        onDrop={(e) => { e.preventDefault(); setIsDraggingMain(false); if (e.dataTransfer.files) handleMainImage(e.dataTransfer.files); }}
                                    >
                                        <Input
                                            id="main-image-upload"
                                            type="file"
                                            accept="image/*"
                                            className="sr-only"
                                            onChange={(e) => e.target.files && handleMainImage(e.target.files)}
                                        />
                                        {mainImage ? (
                                            <div className="relative w-full h-full rounded-lg overflow-hidden group">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={resolveMediaUrl(mainImage)} alt="Main Preview" className="w-full h-full object-cover" />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                    <Button type="button" size="sm" variant="secondary" className="font-bold cursor-pointer">Replace</Button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center text-center gap-2">
                                                <div className="p-3 bg-background rounded-full shadow-sm">
                                                    <Upload className="h-5 w-5 text-primary" />
                                                </div>
                                                <div className="text-xs font-bold text-primary/80">Upload Main Photo</div>
                                            </div>
                                        )}
                                    </label>
                                </div>

                                {/* Gallery Images Section */}
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs font-bold text-primary">Gallery Photos</Label>
                                        <Badge variant="outline" className="text-[10px] py-0 h-5 px-2">GALLERY</Badge>
                                    </div>
                                    <div
                                        className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all duration-200 aspect-[4/5] ${isDraggingGallery ? "border-primary bg-primary/5 ring-4 ring-primary/10" : "border-muted-foreground/20 bg-muted/30 hover:border-primary hover:bg-muted/50"
                                            }`}
                                        onDragOver={(e) => { e.preventDefault(); setIsDraggingGallery(true); }}
                                        onDragLeave={() => setIsDraggingGallery(false)}
                                        onDrop={(e) => { e.preventDefault(); setIsDraggingGallery(false); if (e.dataTransfer.files) handleGalleryImages(e.dataTransfer.files); }}
                                        onClick={() => document.getElementById("gallery-upload")?.click()}
                                    >
                                        <Input
                                            id="gallery-upload"
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            className="hidden"
                                            onChange={(e) => e.target.files && handleGalleryImages(e.target.files)}
                                        />
                                        <div className="flex flex-col items-center text-center gap-2">
                                            <div className="p-3 bg-background rounded-full shadow-sm">
                                                <Plus className="h-5 w-5 text-primary" />
                                            </div>
                                            <div className="text-xs font-bold text-primary/80">Add Gallery Photos</div>
                                        </div>
                                    </div>
                                    {galleryImages.length > 0 && (
                                        <div className="grid grid-cols-4 gap-2 mt-4">
                                            {galleryImages.map((img, i) => (
                                                <div key={i} className="relative aspect-[4/5] rounded-lg overflow-hidden border group/item">
                                                    <img src={resolveMediaUrl(img)} alt="" className="w-full h-full object-cover" />
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); removeGalleryImage(i); }}
                                                        className="absolute top-1 right-1 p-1 bg-destructive/90 text-destructive-foreground rounded-full opacity-0 group-hover/item:opacity-100 transition-opacity cursor-pointer"
                                                    >
                                                        <X className="h-3 w-3" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="name" className="text-xs font-bold">Product Name</Label>
                                    <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Linen Saree" required className="h-9" />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sku" className="text-xs font-bold">SKU Code</Label>
                                    <Input id="sku" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="e.g. LS-001" required className="h-9" />
                                </div>
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="category" className="text-xs font-bold">Category</Label>
                                <Select value={category} onValueChange={(value) => value === "add-category" ? setIsCategoryModalOpen(true) : setCategory(value)}>
                                    <SelectTrigger id="category" className="h-9 cursor-pointer">
                                        <SelectValue placeholder="Select a category" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {dbCategories.map((cat) => <SelectItem key={cat._id} value={cat.name} className="cursor-pointer">{cat.name}</SelectItem>)}
                                        <SelectItem value="add-category" className="cursor-pointer">+ Add Category</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="regular-price" className="text-xs font-bold">Regular Price (₹)</Label>
                                    <Input id="regular-price" type="number" step="0.01" value={regularPrice} onChange={(e) => setRegularPrice(e.target.value)} placeholder="0.00" required className="h-9 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="price" className="text-xs font-bold">Sale Price (₹)</Label>
                                    <Input id="price" type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" required className="h-9 border-primary/50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="stock" className="text-xs font-bold">Available Stock</Label>
                                    <Input id="stock" type="number" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="0" required className="h-9 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="tags" className="text-xs font-bold">Tags</Label>
                                    <Input id="tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. linen, summer" required className="h-9" />
                                </div>
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="short-description" className="text-xs font-bold">Short Description</Label>
                                <textarea id="short-description" value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} placeholder="Brief description of the product" required rows={3} className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none" />
                            </div>

                            <div className="space-y-4 border rounded-xl p-5 bg-muted/10 border-primary/10">
                                <div className="flex items-center justify-between border-b border-primary/10 pb-2">
                                    <h4 className="text-xs font-bold text-primary uppercase tracking-wider">Product Specifications</h4>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="material" className="text-[10px] uppercase text-muted-foreground font-bold">Material</Label>
                                        <Input id="material" value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="e.g. Pure Linen" required className="h-8 text-xs placeholder:text-muted-foreground/60" />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="wash-care" className="text-[10px] uppercase text-muted-foreground font-bold flex items-center gap-1">Wash Care <span className="text-[8px] font-normal opacity-60">(Fixed)</span></Label>
                                        <Input id="wash-care" value={washCare} readOnly tabIndex={-1} className="h-8 text-xs bg-muted border-dashed border-muted-foreground/30 text-muted-foreground/80 cursor-not-allowed shadow-inner focus-visible:ring-0" />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="color" className="text-[10px] uppercase text-muted-foreground font-bold">Color</Label>
                                        <Input id="color" value={color} onChange={(e) => setColor(e.target.value)} placeholder="e.g. Royal Blue" required className="h-8 text-xs placeholder:text-muted-foreground/60" />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="saree-size" className="text-[10px] uppercase text-muted-foreground font-bold flex items-center gap-1">Saree Size <span className="text-[8px] font-normal opacity-60">(Fixed)</span></Label>
                                        <Input id="saree-size" value={sareeSize} readOnly tabIndex={-1} className="h-8 text-xs bg-muted border-dashed border-muted-foreground/30 text-muted-foreground/80 cursor-not-allowed shadow-inner focus-visible:ring-0" />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="blouse-size" className="text-[10px] uppercase text-muted-foreground font-bold flex items-center gap-1">Blouse Size <span className="text-[8px] font-normal opacity-60">(Fixed)</span></Label>
                                        <Input id="blouse-size" value={blouseSize} readOnly tabIndex={-1} className="h-8 text-xs bg-muted border-dashed border-muted-foreground/30 text-muted-foreground/80 cursor-not-allowed shadow-inner focus-visible:ring-0" />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="dispatch" className="text-[10px] uppercase text-muted-foreground font-bold flex items-center gap-1">Dispatch <span className="text-[8px] font-normal opacity-60">(Fixed)</span></Label>
                                        <Input id="dispatch" value={dispatch} readOnly tabIndex={-1} className="h-8 text-xs bg-muted border-dashed border-muted-foreground/30 text-muted-foreground/80 cursor-not-allowed shadow-inner focus-visible:ring-0" />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="disclaimer" className="text-[10px] uppercase text-muted-foreground font-bold flex items-center gap-1">Disclaimer <span className="text-[8px] font-normal opacity-60">(Fixed)</span></Label>
                                        <Input id="disclaimer" value={disclaimer} readOnly tabIndex={-1} className="h-8 text-xs bg-muted border-dashed border-muted-foreground/30 text-muted-foreground/80 cursor-not-allowed shadow-inner focus-visible:ring-0" />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="international-note" className="text-[10px] uppercase text-muted-foreground font-bold flex items-center gap-1">Intl Note <span className="text-[8px] font-normal opacity-60">(Fixed)</span></Label>
                                        <Input id="international-note" value={internationalNote} readOnly tabIndex={-1} className="h-8 text-xs bg-muted border-dashed border-muted-foreground/30 text-muted-foreground/80 cursor-not-allowed shadow-inner focus-visible:ring-0" />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="collection" className="text-xs font-bold text-primary uppercase tracking-wider">Product Collection</Label>
                                    <Select value={productCollection} onValueChange={setProductCollection}>
                                        <SelectTrigger id="collection" className="h-12 border-primary/20 bg-primary/5 cursor-pointer">
                                            <SelectValue placeholder="Normal Collection" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none" className="cursor-pointer">Normal Collection</SelectItem>
                                            {dbCollections.map((col) => (
                                                <SelectItem key={col.key} value={col.key} className="cursor-pointer">
                                                    {col.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-[10px] text-muted-foreground px-1">Select a special collection to feature this product.</p>
                                </div>
                            </div>
                        </div>

                        {/* Video Section */}
                        <div className="bg-card p-6 rounded-xl border shadow-sm space-y-4">
                            <div className="flex items-center justify-between border-b pb-2">
                                <h4 className="text-xs font-bold text-primary uppercase tracking-wider">Product Video</h4>
                                <Badge variant="outline" className="text-[10px] py-0 h-5 px-2">OPTIONAL</Badge>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold">Upload Video File</Label>
                                <div
                                    className="border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all duration-200 border-muted-foreground/20 bg-muted/30 hover:border-primary hover:bg-muted/50"
                                    onClick={() => document.getElementById("video-upload")?.click()}
                                >
                                    <Input
                                        id="video-upload"
                                        type="file"
                                        accept="video/*"
                                        className="hidden"
                                        onChange={handleVideoFileChange}
                                    />
                                    {videoFile ? (
                                        <div className="flex flex-col items-center gap-2 w-full">
                                            <video
                                                src={resolveMediaUrl(videoFile)}
                                                className="w-full max-h-[300px] rounded-lg object-contain bg-black/90 border border-border/50 shadow-inner"
                                                controls
                                                controlsList="nodownload"
                                                preload="metadata"
                                            />
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs text-green-600 font-semibold">Video uploaded</span>
                                                <button
                                                    type="button"
                                                    onClick={(e) => { 
                                                        e.stopPropagation(); 
                                                        if (videoFile && videoFile.startsWith('blob:')) URL.revokeObjectURL(videoFile);
                                                        setVideoFile(null); 
                                                        setVideoFileRaw(null); 
                                                    }}
                                                    className="text-xs text-destructive hover:underline cursor-pointer"
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center text-center gap-2">
                                            <div className="p-3 bg-background rounded-full shadow-sm">
                                                <Upload className="h-5 w-5 text-primary" />
                                            </div>
                                            <div className="text-xs font-bold text-primary/80">Upload Video</div>
                                            <p className="text-[10px] text-muted-foreground">MP4, WebM, MOV</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end pb-8">
                            <Button type="submit" disabled={loading || isSubmitting} size="lg" className="px-10 h-12 text-base font-bold shadow-lg shadow-primary/20 relative overflow-hidden cursor-pointer">
                                <AnimatePresence mode="wait">
                                    {(loading || isSubmitting) ? (
                                        <motion.span
                                            key="loading"
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -10 }}
                                            transition={{ duration: 0.2 }}
                                            className="flex items-center gap-2"
                                        >
                                            <LoadingSpinner size="sm" />
                                            {isSubmitting && !loading ? "Processing Images..." : "Adding Product..."}
                                        </motion.span>
                                    ) : (
                                        <motion.span
                                            key="idle"
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -10 }}
                                            transition={{ duration: 0.2 }}
                                        >
                                            Create Product
                                        </motion.span>
                                    )}
                                </AnimatePresence>
                            </Button>
                        </div>
                    </form>
                </div>

                {/* Preview Section */}
                <div className="w-full xl:w-[400px] shrink-0 bg-background xl:border-l p-6 hidden xl:block">
                    <div className="sticky top-[76px] space-y-6">
                        <div className="flex items-center justify-between border-b pb-4">
                            <h3 className="text-lg font-bold tracking-tight">Live Preview</h3>
                            <Badge variant="outline" className="text-[10px]">REAL-TIME</Badge>
                        </div>
                        <div className="p-2 bg-card rounded-2xl border shadow-sm">
                            <ProductPreviewCard
                                images={[mainImage, ...galleryImages].filter((img): img is string => img !== null)}
                                name={name}
                                sku={sku}
                                category={category}
                                price={price}
                                regularPrice={regularPrice}
                                stock={stock}
                                color={color}
                                tags={tags}
                            />
                        </div>
                        <div className="bg-primary/[0.03] border border-primary/10 rounded-xl p-4">
                            <p className="text-[11px] text-muted-foreground leading-relaxed text-center">
                                This is a pixel-perfect representation of how your product will appear in the shop. Use this to ensure your images and details are optimally presented.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
