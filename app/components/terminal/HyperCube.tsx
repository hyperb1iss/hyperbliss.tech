'use client'

// The mark, on LEDs: a hypercube folding through itself. It rests a beat on the
// exact nested cube each time round, follows the pointer when you walk around
// it, and takes its colors from the console theme.

import { useReducedMotion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { useOnScreen } from '@/hooks/useOnScreen'
import { hypercube, rasterize } from '@/lib/hypercube'
import { css } from '../../../styled-system/css'

/** Odd, so the figure's axis falls on a column of lights instead of between two. */
const LIGHTS = 45
const CELL = 6
const TURN_MS = 5200
/** The columns switch on left to right over this long, like the LED sign. */
const POWER_ON_MS = 500
const MAX_YAW = 0.7
/** Spill below this stays off, which keeps the lines thin. */
const DARK = 0.12

const canvasStyles = css`
  display: block;
  flex-shrink: 0;
  width: 27rem;
  height: 27rem;
  touch-action: pan-y;

  @media (max-width: 640px) {
    width: 17rem;
    height: 17rem;
  }
`

type Rgb = [number, number, number]

const parseHex = (hex: string): Rgb => {
  const n = Number.parseInt(hex.trim().replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** One color per column, left to right through the theme's three lights. */
function columnColors(): Rgb[] {
  const theme = getComputedStyle(document.documentElement)
  const stops = ['--led-3', '--led-1', '--led-2'].map((token) => parseHex(theme.getPropertyValue(token)))
  return Array.from({ length: LIGHTS }, (_, x) => {
    const at = (x / (LIGHTS - 1)) * 2
    const [from, to] = at < 1 ? [stops[0], stops[1]] : [stops[1], stops[2]]
    return from.map((channel, i) => channel + (to[i] - channel) * (at % 1 || (at === 2 ? 1 : 0))) as Rgb
  })
}

/** A light at `level`: its color up to three quarters, then burning toward white. */
function glow([r, g, b]: Rgb, level: number): string {
  const lit = Math.min(1, level / 0.75) ** 0.5
  const white = Math.max(0, (level - 0.75) / 0.25) * 0.55
  const channel = (c: number) => Math.round(c * lit + (255 - c * lit) * white)
  return `rgb(${channel(r)} ${channel(g)} ${channel(b)})`
}

/** Slow through the exact cube at either end of the turn, quick through the fold. */
const dwell = (t: number) => t - (Math.sin(t * Math.PI * 2) / (Math.PI * 2)) * 0.82

export default function HyperCube() {
  const [ref, onScreen] = useOnScreen<HTMLCanvasElement>()
  const still = useReducedMotion()
  // Kept across pauses, so scrolling away and back resumes the same turn.
  const clock = useRef(0)
  const yaw = useRef({ now: 0, target: 0 })

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const cell = Math.round(CELL * Math.min(3, window.devicePixelRatio || 1))
    const gap = Math.max(1, Math.round(cell / 6))
    canvas.width = LIGHTS * cell - gap
    canvas.height = LIGHTS * cell - gap

    let colors = columnColors()
    const draw = () => {
      const { now, target } = yaw.current
      yaw.current.now = now + (target - now) * 0.12
      const grid = rasterize(hypercube(dwell((clock.current / TURN_MS) % 1), yaw.current.now), LIGHTS, true)
      const powered = still ? LIGHTS : (clock.current / POWER_ON_MS) * LIGHTS
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = 'rgba(244, 240, 255, 0.055)'
      for (let i = 0; i < grid.length; i++) {
        if (grid[i] < DARK || i % LIGHTS > powered)
          ctx.fillRect((i % LIGHTS) * cell, Math.floor(i / LIGHTS) * cell, cell - gap, cell - gap)
      }
      for (let i = 0; i < grid.length; i++) {
        const x = i % LIGHTS
        if (grid[i] < DARK || x > powered) continue
        ctx.fillStyle = glow(colors[x], grid[i])
        ctx.fillRect(x * cell, Math.floor(i / LIGHTS) * cell, cell - gap, cell - gap)
      }
    }

    const recolor = new MutationObserver(() => {
      colors = columnColors()
      draw()
    })
    recolor.observe(document.documentElement, { attributeFilter: ['data-terminal-theme'] })

    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      // A tab coming back from the background resumes; it does not jump ahead.
      clock.current += Math.min(100, now - last)
      last = now
      draw()
      frame = requestAnimationFrame(tick)
    }
    if (still || !onScreen) draw()
    else frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      recolor.disconnect()
    }
  }, [onScreen, ref, still])

  return (
    <canvas
      aria-label="A turning hypercube, drawn in LEDs"
      className={canvasStyles}
      onPointerLeave={() => {
        yaw.current.target = 0
      }}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        yaw.current.target = ((e.clientX - box.left) / box.width - 0.5) * 2 * MAX_YAW
      }}
      ref={ref}
      role="img"
    />
  )
}
