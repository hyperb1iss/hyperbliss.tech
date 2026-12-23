'use client'

// The mark, on LEDs. The star flies in along its arc and lands with a flare,
// then pulses of light run up the tail and into it. Point at it to launch it
// again. It takes its colors from the console theme.

import { useReducedMotion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { useOnScreen } from '@/hooks/useOnScreen'
import { cometRows, createComet, type Flight, lightColor, type Rgb } from '@/lib/comet'
import { css } from '../../../styled-system/css'

const COLS = 33
const ROWS = cometRows(COLS)
const CELL = 8

const FLIGHT_MS = 720
const LANDING_MS = 420
/** From one pulse setting off to the next. */
const PULSE_EVERY_MS = 2400
const PULSE_MS = 900
const FLARE_MS = 380

const canvasStyles = css`
  display: block;
  flex-shrink: 0;
  width: 26.4rem;
  aspect-ratio: 33 / 28;
  cursor: pointer;
  touch-action: manipulation;

  @media (max-width: 640px) {
    width: 19.8rem;
  }
`

const parseHex = (hex: string): Rgb => {
  const n = Number.parseInt(hex.trim().replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const themeStops = (): Rgb[] => {
  const theme = getComputedStyle(document.documentElement)
  return ['--led-3', '--led-1', '--led-2'].map((token) => parseHex(theme.getPropertyValue(token)))
}

/** Up at once, then away. */
const flash = (t: number) => (t < 0 || t > 1 ? 0 : (1 - t) ** 2)

/** Where everything is, `ms` after launch. */
export function flightAt(ms: number): Flight {
  if (ms < FLIGHT_MS) return { flare: 0, flown: 1 - (1 - ms / FLIGHT_MS) ** 3, pulse: null }
  const landed = ms - FLIGHT_MS
  if (landed < LANDING_MS) return { flare: flash(landed / LANDING_MS), flown: 1, pulse: null }
  const beat = (landed - LANDING_MS) % PULSE_EVERY_MS
  return {
    flare: flash((beat - PULSE_MS) / FLARE_MS) * 0.6,
    flown: 1,
    pulse: beat < PULSE_MS ? beat / PULSE_MS : null,
  }
}

export default function CometMark() {
  const [ref, onScreen] = useOnScreen<HTMLCanvasElement>()
  const still = useReducedMotion()
  // Kept across pauses, so scrolling away and back does not launch it again.
  const clock = useRef(0)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const cell = Math.round(CELL * Math.min(3, window.devicePixelRatio || 1))
    const gap = Math.max(1, Math.round(cell / 7))
    canvas.width = COLS * cell - gap
    canvas.height = ROWS * cell - gap

    const comet = createComet(COLS)
    let stops = themeStops()
    const draw = () => {
      const { heat, level, sweep } = comet(still ? undefined : flightAt(clock.current))
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      for (let i = 0; i < level.length; i++) {
        ctx.fillStyle = level[i]
          ? `rgb(${lightColor(sweep[i], level[i], heat[i], stops).join(' ')})`
          : 'rgba(244, 240, 255, 0.055)'
        ctx.fillRect((i % COLS) * cell, Math.floor(i / COLS) * cell, cell - gap, cell - gap)
      }
    }

    const recolor = new MutationObserver(() => {
      stops = themeStops()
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
      aria-label="The hyperbliss shooting star, drawn in LEDs"
      className={canvasStyles}
      onPointerEnter={() => {
        if (clock.current > FLIGHT_MS + LANDING_MS) clock.current = 0
      }}
      ref={ref}
      role="img"
    />
  )
}
