"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react"
import { resolveMediaUrl } from "@/lib/media"
import styles from "./auto-scroll-hero.module.css"

export interface SareeSlide {
  _id?: string
  image: string
  title: string
  subtitle?: string
  description?: string
  category?: string
  link?: string
  buttonText?: string
  badge?: string
}

const fallback: SareeSlide = {
  title: "The Art of Linen", badge: "New arrivals", image: "/images/linen-verandah.webp",
  description: "Airy weaves, delicate zari and the quiet beauty of handloom.",
  buttonText: "Shop the collection", link: "/collections",
}

const duration = 6500
const number = (value: number) => String(value).padStart(2, "0")
const portraits = [
  "/images/atelier-1.webp",
  "/images/atelier-2.webp",
  "/images/atelier-3.webp",
]
const originals = [
  fallback.image,
  "/images/festive-linen-palace-banner.jpg",
  "/images/festive-sale-heritage-banner.jpg",
]

function CampaignPhoto({ image, position, priority }: { image: string; position: number; priority: boolean }) {
  const [failed, setFailed] = useState(false)
  const original = originals.indexOf(image)
  const usePortrait = failed || !image || original >= 0
  const src = usePortrait ? portraits[original >= 0 ? original : position] : resolveMediaUrl(image)
  return (
    <div className={styles.frame} data-portrait={usePortrait}>
      <Image src={src} alt="" fill unoptimized loading="eager"
        fetchPriority={priority ? "high" : "auto"} className={styles.photo}
        onError={() => setFailed(true)} />
    </div>
  )
}

export function AutoScrollHero({ initialSlides = [] }: { initialSlides?: SareeSlide[] }) {
  const slides = initialSlides.length ? initialSlides.slice(0, 3) : [fallback]
  const count = slides.length
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [visible, setVisible] = useState(false)
  const [ready, setReady] = useState(false)
  const section = useRef<HTMLElement>(null)
  const touch = useRef<[number, number] | null>(null)
  const active = index % count
  const playing = visible && !paused && count > 1
  const move = (step: number) => setIndex(i => (i + count + step) % count)

  useEffect(() => {
    const node = section.current
    if (!node) return
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const syncMotion = () => setPaused(motion.matches)
    syncMotion()
    let inView = true
    const sync = () => setVisible(inView && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      sync()
    })
    observer.observe(node)
    motion.addEventListener("change", syncMotion)
    document.addEventListener("visibilitychange", sync)
    return () => {
      observer.disconnect()
      motion.removeEventListener("change", syncMotion)
      document.removeEventListener("visibilitychange", sync)
    }
  }, [])

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => setIndex(i => (i + 1) % count), duration)
    return () => window.clearTimeout(timer)
  }, [count, active, playing])

  // Prioritise the first photograph before loading the other two.
  useEffect(() => {
    if (!visible || ready || count < 2) return
    const timer = window.setTimeout(() => setReady(true), 2200)
    return () => window.clearTimeout(timer)
  }, [visible, ready, count])

  return (
    <section ref={section} className={styles.hero} data-paused={!playing} aria-label="Featured sarees"
      aria-roledescription="carousel" style={{ "--duration": duration + "ms" } as CSSProperties}
      onFocusCapture={e => { if (e.target.matches(":focus-visible")) setPaused(true) }}
      onPointerDownCapture={() => setReady(true)}
      onKeyDown={e => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault()
          move(e.key === "ArrowRight" ? 1 : -1)
        }
      }}
      onTouchStart={e => {
        const t = e.touches[0]
        touch.current = e.touches.length === 1 ? [t.clientX, t.clientY] : null
      }}
      onTouchEnd={e => {
        if (!touch.current) return
        const dx = e.changedTouches[0].clientX - touch.current[0]
        const dy = e.changedTouches[0].clientY - touch.current[1]
        touch.current = null
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1)
      }}
    >
      {slides.map((slide, i) => {
        const current = i === active
        const words = (slide.title.trim() || "Handloomer").split(/\s+/)
        const last = words.pop()
        const eyebrow = slide.badge || slide.category
        const copy = slide.description || slide.subtitle
        return (
          <div key={slide._id ?? i} role="group" aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`} aria-hidden={!current} inert={!current}
            data-active={current} className={styles.slide}>
            {(i === 0 || ready || current) && (
              <CampaignPhoto key={slide.image} image={slide.image} position={i} priority={i === 0} />
            )}
            <div className={styles.shade} />
            <div className={styles.copy}>
              {eyebrow && <p className={styles.label}>{eyebrow}</p>}
              <h2 className={styles.title} data-long={slide.title.length > 20}>{words.join(" ")} <em>{last}</em></h2>
              {copy && <p className={styles.description}>{copy}</p>}
              <Link href={slide.link || "/collections"} prefetch={false} className={styles.cta}>
                {slide.buttonText || "Explore collection"} <ArrowRight size={20} strokeWidth={1.4} />
              </Link>
            </div>
          </div>
        )
      })}
      {count > 1 && (
        <div className={styles.controls}>
          <div className={styles.pager}>
            <span>{number(active + 1)}</span>
            {slides.map((slide, i) => (
              <button type="button" key={slide._id ?? i} onClick={() => setIndex(i)}
                aria-label={`Go to slide ${i + 1}`} aria-current={i === active}>
                <span>{i === active && <i key={playing ? "run" : "stop"} data-playing={playing} />}</span>
              </button>
            ))}
            <span>{number(count)}</span>
          </div>
          <div className={styles.arrows}>
            <button type="button" onClick={() => move(-1)} aria-label="Previous slide"><ArrowLeft size={19} /></button>
            <button type="button" onClick={() => setPaused(p => !p)} aria-label={paused ? "Play slideshow" : "Pause slideshow"}>
              {paused ? <Play size={15} /> : <Pause size={15} />}
            </button>
            <button type="button" onClick={() => move(1)} aria-label="Next slide"><ArrowRight size={19} /></button>
          </div>
        </div>
      )}
    </section>
  )
}
