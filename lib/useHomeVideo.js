"use client"

import { useEffect, useRef, useState } from "react"
import previews from "./home-previews.json"

// Only the homepage uses the short, silent renditions. Never rewrite signed URLs.
function previewFor(source) {
  const origin = "https://pub-f54fad280ec34c659747cdd738e55b2d.r2.dev"
  const name = source?.startsWith(origin + "/") && previews[source.slice(origin.length)]
  return name ? "/previews/" + name : source
}

const cards = new Map()
let observer, motion, timer

function release(video) {
  if (!video.paused) video.pause()
  if (video.hasAttribute("src")) {
    video.removeAttribute("src")
    video.load()
  }
}

function reconcile() {
  const connection = navigator.connection
  const manualOnly = motion.matches || connection?.saveData
  const slow = /^(slow-2g|2g|3g)$/.test(connection?.effectiveType || "")
  const limit = slow ? 1 : window.innerWidth >= 1024 ? 4 : 2
  const candidates = [...cards.values()].filter(c =>
    !document.hidden && !c.stopped && c.ratio > 0 &&
    (c.manual || (!manualOnly && c.ratio >= (c.active ? 0.2 : 0.4)))
  )
  candidates.sort((a,b) => b.manual - a.manual || b.ratio - a.ratio || a.last - b.last)
  const selected = new Set(candidates.slice(0, limit))
  for (const c of cards.values()) {
    if (selected.has(c)) continue
    if (c.active) {
      c.active = false
      c.version++
      c.setPlaying(false)
    }
    if (!c.video.paused) c.video.pause()
    if (!c.ratio || document.hidden) release(c.video)
  }
  for (const c of selected) {
    if (c.active) continue
    c.active = true
    const version = ++c.version
    const video = c.video
    video.muted = true
    if (!video.hasAttribute("src")) video.src = c.source
    video.play()?.catch(() => {
      if (version !== c.version || !cards.has(video)) return
      c.stopped = true
      c.setPlaying(false)
      reconcile()
    })
  }
  // Rotate equally visible rows only after a full preview has had time to play.
  if (timer) clearTimeout(timer)
  timer = candidates.length > limit && !manualOnly ? setTimeout(() => {
    for (const c of selected) if (!c.manual) c.last = performance.now()
    reconcile()
  }, 7000) : null
}

function observeGrid() {
  motion = window.matchMedia("(prefers-reduced-motion: reduce)")
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const c = cards.get(entry.target)
      if (!c) continue
      c.ratio = entry.isIntersecting ? entry.intersectionRatio : 0
      if (!c.ratio) c.manual = 0
    }
    reconcile()
  }, { threshold: [0, .01, .2, .4, .6, .8, 1] })
  document.addEventListener("visibilitychange", reconcile)
  window.addEventListener("resize", reconcile)
  motion.addEventListener?.("change", reconcile)
  navigator.connection?.addEventListener?.("change", reconcile)
}

export function useHomeVideo(source) {
  const videoRef = useRef(null)
  const [isPlaying, setPlaying] = useState(false)
  useEffect(() => {
    const video = videoRef.current
    if (!video || !source) return
    if (!cards.size) observeGrid()
    const c = { video, source: previewFor(source), ratio: 0, active: false, stopped: false,
      version: 0, manual: 0, last: 0, setPlaying }
    cards.set(video, c)
    setPlaying(false)
    const playing = () => {
      if (c.active) setPlaying(true)
      else video.pause()
    }
    const paused = () => { if (video.paused) setPlaying(false) }
    const failed = () => {
      if (!c.active || !video.error) return
      c.version++
      c.active = false
      setPlaying(false)
      release(video)
      if (c.source !== source) c.source = source
      else c.stopped = true
      reconcile()
    }
    video.addEventListener("playing", playing)
    video.addEventListener("pause", paused)
    video.addEventListener("error", failed)
    observer.observe(video)
    return () => {
      observer.unobserve(video)
      cards.delete(video)
      c.version++
      video.removeEventListener("playing", playing)
      video.removeEventListener("pause", paused)
      video.removeEventListener("error", failed)
      release(video)
      if (cards.size) return reconcile()
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener("visibilitychange", reconcile)
      window.removeEventListener("resize", reconcile)
      motion.removeEventListener?.("change", reconcile)
      navigator.connection?.removeEventListener?.("change", reconcile)
    }
  }, [source])

  function togglePlay() {
    const c = cards.get(videoRef.current)
    if (!c) return
    c.stopped = !c.video.paused
    c.manual = c.stopped ? 0 : Date.now()
    if (!c.stopped) {
      c.active = false
      if (c.video.error) release(c.video)
    }
    reconcile()
  }
  return { videoRef, isPlaying, togglePlay }
}
