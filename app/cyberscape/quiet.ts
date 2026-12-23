// app/cyberscape/quiet.ts
//
// Calm space around the logo and the nav, so nothing bright runs through words
// people are trying to read. Mark an element with `data-quiet` to give it some.

import type { Band } from './scene'

/** The mask is only ever soft shapes, so a quarter of the size is plenty. */
const MASK_SCALE = 0.25
const FEATHER = 16
const GAP = 14

/** Measures the band and the words in it, relative to the nav's top left corner. */
export function measureBand(nav: HTMLElement): Band {
  const { width, height, left, top } = nav.getBoundingClientRect()
  const zones = Array.from(nav.querySelectorAll('[data-quiet]'))
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => ({ height: rect.height, left: rect.left - left, top: rect.top - top, width: rect.width }))

  let openLeft = 0
  let openRight = width
  for (const zone of zones) {
    if (zone.left + zone.width / 2 < width / 2) openLeft = Math.max(openLeft, zone.left + zone.width + GAP)
    else openRight = Math.min(openRight, zone.left - GAP)
  }
  return { height, openLeft, openRight, width, zones }
}

/** A soft-edged stencil of the quiet zones, for erasing what sits behind them. */
export function quietMask({ width, height, zones }: Band): HTMLCanvasElement | null {
  const mask = document.createElement('canvas')
  mask.width = Math.max(1, Math.round(width * MASK_SCALE))
  mask.height = Math.max(1, Math.round(height * MASK_SCALE))
  const ctx = mask.getContext('2d')
  if (!ctx || zones.length === 0) return null

  // Safari has no canvas `filter`, but every browser can blur a shadow. Draw the
  // shape out of sight and keep only what it casts.
  const away = mask.width * 2
  ctx.shadowColor = 'rgba(0,0,0,0.92)'
  ctx.shadowBlur = FEATHER * MASK_SCALE * 2
  ctx.shadowOffsetX = away
  ctx.fillStyle = '#000'
  for (const zone of zones) {
    ctx.fillRect(
      zone.left * MASK_SCALE - away,
      zone.top * MASK_SCALE,
      zone.width * MASK_SCALE,
      zone.height * MASK_SCALE,
    )
  }
  return mask
}
