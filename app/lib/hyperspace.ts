// `hyperbliss.activate()`: fall through the middle of the hypercube. Each one
// that passes has another nested inside it, a little further round its turn, so
// there is always a next one coming.

import { hypercube } from './hypercube'

const DEFAULT_SECONDS = 8
const MAX_SECONDS = 60
const FADE_MS = 500
/** Hypercubes in flight at once, and how many times larger each is than the next. */
const LAYERS = 9
const RATIO = 2.1
/** Layers passed per second. */
const SPEED = 1.15

const STOPS = [
  [128, 255, 234],
  [198, 92, 255],
  [255, 106, 193],
]

/** Cyan through violet to pink and back, wrapping, so the color never jumps. */
function hue(t: number): string {
  const at = (1 - Math.abs((((t % 1) + 1) % 1) * 2 - 1)) * 2
  const [from, to] = at < 1 ? [STOPS[0], STOPS[1]] : [STOPS[1], STOPS[2]]
  return from.map((c, i) => Math.round(c + (to[i] - c) * (at < 1 ? at : at - 1))).join(' ')
}

let running = false

/** Fly for a while. Any key or click lands early. Returns what to tell whoever asked. */
export function activate(seconds = DEFAULT_SECONDS): string {
  if (running) return 'already in hyperspace'
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    return 'this machine asks for less motion, so we are staying put'

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return 'no canvas here to fly through'
  running = true

  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:11000;background:#050308'
  document.body.append(canvas)
  canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' })

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = window.innerWidth * dpr
    canvas.height = window.innerHeight * dpr
  }
  resize()

  const length = Math.min(MAX_SECONDS, Math.max(1, Number(seconds) || DEFAULT_SECONDS)) * 1000
  const start = performance.now()
  let frame = 0
  let landing = false

  const land = () => {
    if (landing) return
    landing = true
    window.removeEventListener('keydown', land)
    window.removeEventListener('pointerdown', land)
    window.removeEventListener('resize', resize)
    canvas.style.pointerEvents = 'none'
    canvas.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_MS,
      easing: 'ease-in',
      fill: 'forwards',
    }).onfinish = () => {
      cancelAnimationFrame(frame)
      canvas.remove()
      running = false
    }
  }

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw)
    const t = (now - start) / 1000
    if (now - start > length) land()

    const { width, height } = canvas
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = 'rgb(5 3 8 / 0.38)'
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'

    const passed = t * SPEED
    const reach = Math.hypot(width, height) * 1.6
    for (let i = 0; i < LAYERS; i++) {
      // 0 as it appears at the vanishing point, 1 as it goes by.
      const near = ((i + passed) % LAYERS) / LAYERS
      const id = i - Math.floor((i + passed) / LAYERS) * LAYERS
      const size = reach * RATIO ** ((near - 1) * LAYERS)
      const light = Math.min(1, near * 3) * Math.min(1, (1 - near) * 5)
      const roll = id * 0.35 + t * 0.12
      const [cos, sin] = [Math.cos(roll) * size, Math.sin(roll) * size]
      ctx.strokeStyle = `rgb(${hue(id / LAYERS + t * 0.05)} / ${light.toFixed(3)})`
      ctx.lineWidth = Math.max(1, size * 0.004)
      ctx.beginPath()
      for (const { a, b } of hypercube(t * 0.16 + id * 0.11 + LAYERS)) {
        ctx.moveTo(width / 2 + a.x * cos - a.y * sin, height / 2 + a.x * sin + a.y * cos)
        ctx.lineTo(width / 2 + b.x * cos - b.y * sin, height / 2 + b.x * sin + b.y * cos)
      }
      ctx.stroke()
    }
  }
  frame = requestAnimationFrame(draw)

  window.addEventListener('resize', resize)
  // Not on this tick: the key that ran the command is still on its way up.
  setTimeout(() => {
    if (landing) return
    window.addEventListener('keydown', land)
    window.addEventListener('pointerdown', land)
  }, 300)

  return 'hold on'
}
