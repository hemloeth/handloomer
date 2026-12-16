"use client"

import { useEffect, useState, type FormEvent } from "react"
import { ArrowUpRight, Check, Loader2, Upload } from "lucide-react"
import imageCompression from "browser-image-compression"
import { Button } from "@/components/ui/button"
import { apiGet, apiUpload } from "@/lib/api"
import { resolveMediaUrl } from "@/lib/media"
import type { SareeSlide } from "@/components/sections/auto-scroll-hero"

type Slide = SareeSlide & { _id: string }
type Response = { success: boolean; slides: Slide[]; message?: string }

export default function HeroAdminPage() {
  const [slides, setSlides] = useState<Slide[]>([])
  const [index, setIndex] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    apiGet<Response>("/api/hero").then(data => {
      if (!data.success || !data.slides?.length) throw new Error("No slides available. Check the hero API.")
      if (active) setSlides(data.slides)
    }).catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const slide = slides[index]
  if (loading) return <p className="p-8">Loading slides...</p>
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Homepage hero</h1>
          <p className="mt-1 text-sm text-muted-foreground">Handloomer slides change every 6.5 seconds.</p>
        </div>
        <a href="/" target="_blank" rel="noopener" className="flex items-center gap-1 text-sm underline underline-offset-4">
          View homepage <ArrowUpRight size={16} />
        </a>
      </header>
      <div className="flex gap-2">
        {slides.slice(0, 3).map((item, i) => (
          <Button type="button" key={item._id} disabled={saving} aria-pressed={index === i}
            variant={index === i ? "default" : "outline"}
            onClick={() => {
              if (index === i || (dirty && !window.confirm("Discard unsaved changes?"))) return
              setDirty(false)
              setIndex(i)
              setNotice("")
              setError("")
            }}>
            Slide {i + 1}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-800">{notice}</p>}
      {slide && (
        <SlideEditor key={slide._id + slide.image} slide={slide} saving={saving}
          onChange={() => { setDirty(true); setNotice(""); setError("") }}
          onSave={async (data) => {
            setSaving(true)
            setNotice("")
            setError("")
            try {
              const file = data.get("image")
              if (file instanceof File && file.size) {
                const compressed = await imageCompression(file, {
                  maxSizeMB: 2, maxWidthOrHeight: 2400, useWebWorker: false,
                })
                data.set("image", compressed, compressed.name || file.name)
              }
              const response = await apiUpload<Response>("/api/hero/" + slide._id, data, "PUT")
              if (!response.success) throw new Error(response.message || "Could not save slide")
              setSlides(response.slides)
              setDirty(false)
              setNotice("Slide saved. Refresh the homepage to see the update.")
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not save slide")
            } finally {
              setSaving(false)
            }
          }} />
      )}
    </div>
  )
}

function SlideEditor({ slide, saving, onSave, onChange }: {
  slide: Slide
  saving: boolean
  onSave: (data: FormData) => Promise<void>
  onChange: () => void
}) {
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState(resolveMediaUrl(slide.image))
  const [title, setTitle] = useState(slide.title || "")
  const [badge, setBadge] = useState(slide.badge || slide.category || "")
  const [copy, setCopy] = useState(slide.description || slide.subtitle || "")
  const [button, setButton] = useState(slide.buttonText || "Explore collection")
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData()
    data.set("title", title.trim())
    data.set("badge", badge.trim())
    data.set("description", copy.trim())
    data.set("buttonText", button.trim())
    // Keep legacy secondary labels from resurfacing after clearing optional text.
    if (!badge.trim()) data.set("category", "")
    if (!copy.trim()) data.set("subtitle", "")
    if (file) data.set("image", file)
    void onSave(data)
  }

  const input = "mt-1.5 block w-full rounded-md border bg-background p-3 font-normal"
  return (
    <form onSubmit={submit} onChange={onChange} className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-3">
        <div className="relative aspect-[1.8] overflow-hidden rounded-lg bg-stone-900">
          {/* Local object URLs and remote artwork share the same preview. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Selected hero artwork" className="absolute inset-0 h-full w-full object-cover object-top" />
          <div className="absolute inset-0 flex flex-col justify-center bg-gradient-to-r from-black/70 to-transparent p-[7%] text-white">
            <span className="text-[10px] uppercase tracking-widest">{badge}</span>
            <p className="mt-2 max-w-[65%] break-words font-serif text-3xl sm:text-4xl">{title}</p>
          </div>
        </div>
        <label className="flex w-fit cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-sm focus-within:ring-2">
          <Upload size={16} /> Replace image
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={saving}
            onChange={e => { const selected = e.target.files?.[0]; if (selected) setFile(selected) }} />
        </label>
        <p className="text-xs text-muted-foreground">Use a wide JPG, PNG or WebP, ideally 1920 x 960 with the subject on the right.</p>
      </div>
      <fieldset disabled={saving} className="space-y-4 rounded-lg border bg-card p-5 text-sm font-medium">
        <label className="block">Small heading
          <input className={input} value={badge} maxLength={32} onChange={e => setBadge(e.target.value)} />
        </label>
        <label className="block">Title
          <input className={input} required value={title} maxLength={32} onChange={e => setTitle(e.target.value)} />
        </label>
        <label className="block">Description
          <textarea rows={3} className={input} value={copy} maxLength={110} onChange={e => setCopy(e.target.value)} />
        </label>
        <label className="block">Button text
          <input className={input} required value={button} maxLength={30} onChange={e => setButton(e.target.value)} />
        </label>
        <Button disabled={saving || !title.trim() || !button.trim()} type="submit" className="w-full">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
          {saving ? "Saving..." : "Save slide"}
        </Button>
      </fieldset>
    </form>
  )
}
