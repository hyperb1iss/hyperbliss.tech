// app/cyberscape/CyberScape.ts
//
// The header's living light field. This file owns the canvas, the input and the
// clock; scene.ts decides what happens and render.ts draws it.

import { createGlitch } from './glitch'
import { measureBand, quietMask } from './quiet'
import { drawScene } from './render'
import { createScene, resizeScene, type Scene, stepScene, strike } from './scene'

declare global {
  interface Window {
    /** Debug hook: `glitch` fires a glitch, `stats` logs what is on screen. */
    cyberScapePerformance?: (command: string) => void
  }
}

interface Quality {
  pixelRatio: number
  density: number
}

/** Best first. A device that cannot hold the frame rate moves down while that helps. */
const QUALITY: readonly Quality[] = [
  { density: 1, pixelRatio: 2 },
  { density: 0.8, pixelRatio: 1.5 },
  { density: 0.55, pixelRatio: 1 },
]
const SLOW_FRAME_SECONDS = 1 / 45
const FRAMES_PER_CHECK = 90

let strikeAt: ((x: number, y: number) => void) | null = null

/** Sends a wave of light through the band from a point, in canvas pixels. */
export const triggerCyberScapeAnimation = (x: number, y: number) => strikeAt?.(x, y)

const isModestDevice = () => {
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number }
  return (deviceMemory ?? 8) < 4 || (navigator.hardwareConcurrency || 8) < 4
}

export interface CyberScapeOptions {
  /** Draw one settled frame and stop, for people who asked for less motion. */
  still?: boolean
}

/** Starts CyberScape on a canvas that fills `nav`. Returns a function that stops it. */
export const initializeCyberScape = (
  canvas: HTMLCanvasElement,
  nav: HTMLElement,
  { still = false }: CyberScapeOptions = {},
) => {
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}

  let quality = isModestDevice() ? 1 : 0
  let mask: HTMLCanvasElement | null = null
  let scene: Scene | null = null
  const glitch = createGlitch()

  /** Fits the canvas and the scene to the nav, then redraws, since resizing a canvas blanks it. */
  const refit = () => {
    const band = measureBand(nav)
    const { width, height } = band
    if (width < 1 || height < 1) return
    mask = quietMask(band)
    const ratio = Math.min(window.devicePixelRatio || 1, QUALITY[quality].pixelRatio)
    const [pixelWidth, pixelHeight] = [Math.round(width * ratio), Math.round(height * ratio)]
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)

    if (scene) resizeScene(scene, band)
    else scene = createScene(band)
    if (still) for (let i = 0; i < 30; i++) stepScene(scene, 0.1)
    drawScene(ctx, scene, mask)
  }
  refit()

  const observer = new ResizeObserver(refit)
  observer.observe(nav)
  // Late fonts and breakpoints move the words the quiet zones protect
  for (const element of nav.querySelectorAll('[data-quiet]')) observer.observe(element)
  window.addEventListener('resize', refit)

  if (still) {
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', refit)
    }
  }

  strikeAt = (x, y) => {
    if (scene) strike(scene, x, y)
  }

  // The nav lets pointer events through, so watch the window and test the band
  // itself. Touches have no hover: only a real pointer counts as being over it.
  const onPointerMove = (event: PointerEvent) => {
    if (!scene || event.pointerType === 'touch') return
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const over = x >= 0 && x <= rect.width && y >= 0 && y <= rect.height
    if (over && scene.pointer.over) {
      scene.pointer.flickX += x - scene.pointer.x
      scene.pointer.flickY += y - scene.pointer.y
    }
    scene.pointer.over = over
    if (!over) return
    scene.pointer.x = x
    scene.pointer.y = y
    scene.idleFor = 0
  }
  const onPointerOut = (event: PointerEvent) => {
    if (scene && event.relatedTarget === null) scene.pointer.over = false
  }

  // A hovered nav link draws nearby lights in around it
  const linkUnder = (target: EventTarget | null) => {
    const link = target instanceof Element ? target.closest('a[href]') : null
    return link && nav.contains(link) ? link : null
  }
  const onLinkOver = (event: PointerEvent) => {
    const link = linkUnder(event.target)
    if (!scene || !link || event.pointerType === 'touch') return
    const origin = canvas.getBoundingClientRect()
    const rect = link.getBoundingClientRect()
    scene.magnet.x = rect.left + rect.width / 2 - origin.left
    scene.magnet.y = rect.top + rect.height / 2 - origin.top
    scene.magnet.halfWidth = rect.width / 2
    scene.magnet.target = 1
  }
  const onLinkOut = (event: PointerEvent) => {
    if (scene && linkUnder(event.target) && !linkUnder(event.relatedTarget)) scene.magnet.target = 0
  }

  // Scrolling slides the layers past each other, near ones furthest
  let lastScrollY = window.scrollY
  const onScroll = () => {
    const moved = window.scrollY - lastScrollY
    lastScrollY = window.scrollY
    if (scene) scene.scroll = Math.max(-26, Math.min(26, scene.scroll + moved * 0.12))
  }

  const passive = { passive: true }
  window.addEventListener('pointermove', onPointerMove, passive)
  window.addEventListener('pointerout', onPointerOut, passive)
  window.addEventListener('scroll', onScroll, passive)
  nav.addEventListener('pointerover', onLinkOver, passive)
  nav.addEventListener('pointerout', onLinkOut, passive)

  let frame = 0
  let lastFrame = performance.now()
  let framesSeen = 0
  let secondsSeen = 0

  const bestQuality = quality
  let averageAtBest = 0
  let qualitySettled = false

  const setQuality = (level: number) => {
    quality = level
    if (scene) scene.density = QUALITY[level].density
    refit()
  }

  const watchFrameRate = (seconds: number) => {
    // A gap this long is a hidden tab or a stall, not a slow device
    if (qualitySettled || seconds > 0.25) return
    framesSeen++
    secondsSeen += seconds
    if (framesSeen < FRAMES_PER_CHECK) return
    const average = secondsSeen / framesSeen
    framesSeen = 0
    secondsSeen = 0

    if (average <= SLOW_FRAME_SECONDS) return
    if (quality === bestQuality) averageAtBest = average
    if (quality < QUALITY.length - 1) setQuality(quality + 1)
    else {
      // Nothing left to give up. If drawing so much less changed nothing, the
      // browser is capping the rate (iOS does in low power mode), so go back to
      // the sharp picture.
      qualitySettled = true
      if (average > averageAtBest * 0.9) setQuality(bestQuality)
    }
  }

  const animate = () => {
    frame = requestAnimationFrame(animate)
    if (!scene) return
    const now = performance.now()
    const seconds = Math.max(0, (now - lastFrame) / 1000)
    lastFrame = now
    watchFrameRate(seconds)
    stepScene(scene, seconds)
    drawScene(ctx, scene, mask)
    glitch.apply(ctx, Math.min(seconds, 0.1), scene.energy < 0.8)
  }
  frame = requestAnimationFrame(animate)

  window.cyberScapePerformance = (command) => {
    if (command === 'glitch') glitch.trigger()
    else if (command === 'stats' && scene) {
      const { energy, lights, links, pulses } = scene
      console.log(JSON.stringify({ energy, lights: lights.length, links: links.size, pulses: pulses.length, quality }))
    } else console.log("Try cyberScapePerformance('glitch') or cyberScapePerformance('stats')")
  }

  return () => {
    cancelAnimationFrame(frame)
    strikeAt = null
    window.cyberScapePerformance = undefined
    observer.disconnect()
    window.removeEventListener('resize', refit)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerout', onPointerOut)
    window.removeEventListener('scroll', onScroll)
    nav.removeEventListener('pointerover', onLinkOver)
    nav.removeEventListener('pointerout', onLinkOut)
  }
}
