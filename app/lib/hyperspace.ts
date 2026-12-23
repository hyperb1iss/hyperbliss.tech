// `hyperbliss.activate()`: the jump. Stars hold for a breath, then stretch into
// streaks of the brand's own light until the jump is over.

import { sweepAt } from './comet'

const DEFAULT_SECONDS = 8
const MAX_SECONDS = 60
const FADE_MS = 500
const STARS = 520
/** Until the drive is at full speed. */
const SPOOL_SECONDS = 1.6
/** Depth crossed per second at full speed, where the whole field is 1 deep. */
const SPEED = 0.62
/** How far a star smears along its path at full speed. */
const STREAK = 0.16

let running = false

const born = (z: number) => ({
  angle: Math.random() * Math.PI * 2,
  color: sweepAt(Math.random()).join(' '),
  // Never straight ahead, which would sit there and swell instead of passing.
  radius: 0.06 + Math.random() * 0.9,
  z,
})

/** Jump for a while. Any key or click drops out early. Returns what to tell whoever asked. */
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

  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const resize = () => {
    canvas.width = window.innerWidth * dpr
    canvas.height = window.innerHeight * dpr
  }
  resize()

  const length = Math.min(MAX_SECONDS, Math.max(1, Number(seconds) || DEFAULT_SECONDS)) * 1000
  const stars = Array.from({ length: STARS }, () => born(Math.random()))
  const start = performance.now()
  let last = start
  let frame = 0
  let landing = false

  const land = () => {
    if (landing) return
    landing = true
    window.removeEventListener('keydown', land)
    window.removeEventListener('pointerdown', land)
    window.removeEventListener('resize', resize)
    canvas.style.pointerEvents = 'none'
    const fade = canvas.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_MS,
      easing: 'ease-in',
      fill: 'forwards',
    })
    fade.onfinish = () => {
      cancelAnimationFrame(frame)
      canvas.remove()
      running = false
    }
  }

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (now - start > length) land()

    const { width, height } = canvas
    const drive = Math.min(1, (now - start) / 1000 / SPOOL_SECONDS) ** 3
    const scale = Math.hypot(width, height) * 0.16
    ctx.clearRect(0, 0, width, height)
    ctx.lineCap = 'round'
    for (const [i, star] of stars.entries()) {
      star.z -= dt * SPEED * (0.02 + drive)
      if (star.z <= 0.03) stars[i] = born(1)
      const [cos, sin] = [Math.cos(star.angle), Math.sin(star.angle)]
      const near = (star.radius / star.z) * scale
      const far = (star.radius / (star.z + STREAK * drive)) * scale
      ctx.strokeStyle = `rgb(${star.color} / ${Math.min(1, (1 - star.z) * 1.8).toFixed(3)})`
      ctx.lineWidth = dpr * (0.8 + (1 - star.z) * 2.4)
      ctx.beginPath()
      ctx.moveTo(width / 2 + cos * far, height / 2 + sin * far)
      ctx.lineTo(width / 2 + cos * near, height / 2 + sin * near + 0.01)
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
