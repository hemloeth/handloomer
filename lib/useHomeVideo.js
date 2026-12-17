"use client"

import { useEffect, useRef, useState } from "react"
import previews from "./home-previews.json"

// Only the homepage uses the short, silent renditions. Never rewrite signed URLs.
function previewFor(source) {
  const origin = "https://pub-f54fad280ec34c659747cdd738e55b2d.r2.dev"
  const name = source?.startsWith(origin + "/") && previews[source.slice(origin.length)]
  return name ? "/previews/" + name + "?portrait=2" : source
}

export function useHomeVideo(source) {
  const videoRef = useRef(null)
  const toggle = useRef(null)
  const [isPlaying, setPlaying] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (!video || !source) return
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const connection = navigator.connection
    let visible = false
    let pausedByUser = false
    let manual = false
    let version = 0
    let url = previewFor(source)

    function stop(release) {
      version++
      video.autoplay = false
      video.pause()
      if (release && video.hasAttribute("src")) {
        video.removeAttribute("src")
        video.load()
      }
    }

    function update() {
      if (!visible || document.hidden || pausedByUser ||
          (!manual && (motion.matches || connection?.saveData))) {
        stop(!visible || document.hidden)
        setPlaying(false)
        return
      }
      if (!video.paused) return
      const attempt = ++version
      video.defaultMuted = true
      video.muted = true
      video.playsInline = true
      video.autoplay = true
      if (!video.hasAttribute("src")) video.src = url
      video.play()?.catch(() => {
        if (attempt === version) setPlaying(false)
      })
    }

    function failed() {
      if (!video.error) return
      setPlaying(false)
      stop(true)
      if (url !== source) {
        url = source
        update()
      }
    }

    toggle.current = () => {
      pausedByUser = !video.paused
      manual = !pausedByUser
      visible = true
      update()
    }

    const playing = () => setPlaying(true)
    const paused = () => { if (video.paused) setPlaying(false) }
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.05
      if (!visible) manual = false
      update()
    }, { threshold: [0, 0.05] })

    setPlaying(false)
    video.addEventListener("playing", playing)
    video.addEventListener("pause", paused)
    video.addEventListener("error", failed)
    observer.observe(video)
    document.addEventListener("visibilitychange", update)
    motion.addEventListener?.("change", update)
    connection?.addEventListener?.("change", update)
    return () => {
      toggle.current = null
      observer.disconnect()
      document.removeEventListener("visibilitychange", update)
      motion.removeEventListener?.("change", update)
      connection?.removeEventListener?.("change", update)
      video.removeEventListener("playing", playing)
      video.removeEventListener("pause", paused)
      video.removeEventListener("error", failed)
      stop(true)
    }
  }, [source])

  return { videoRef, isPlaying, togglePlay: () => toggle.current?.() }
}
