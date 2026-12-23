// app/cyberscape/palette.ts
//
// SilkCircuit as one loop of colour, in the order the logo runs it: cyan, purple,
// pink, and back again. A colour is a position on this loop, from 0 to 1.

export interface Tone {
  r: number
  g: number
  b: number
}

const LOOP: readonly Tone[] = [
  { b: 240, g: 255, r: 0 }, // #00fff0
  { b: 255, g: 89, r: 162 }, // #a259ff
  { b: 216, g: 117, r: 255 }, // #ff75d8
  { b: 255, g: 89, r: 162 },
]

const TONE_COUNT = 48

export const mix = (from: Tone, to: Tone, amount: number): Tone => ({
  b: Math.round(from.b + (to.b - from.b) * amount),
  g: Math.round(from.g + (to.g - from.g) * amount),
  r: Math.round(from.r + (to.r - from.r) * amount),
})

const WHITE: Tone = { b: 255, g: 255, r: 255 }

const TONES: readonly Tone[] = Array.from({ length: TONE_COUNT }, (_, i) => {
  const at = (i / TONE_COUNT) * LOOP.length
  const index = Math.floor(at)
  return mix(LOOP[index], LOOP[(index + 1) % LOOP.length], at - index)
})

const wrapIndex = (at: number) => ((Math.floor(at * TONE_COUNT) % TONE_COUNT) + TONE_COUNT) % TONE_COUNT

/**
 * Lingers on cyan and pink and hurries through the purple between them, which
 * the loop passes twice. Without it half of everything would be purple.
 */
export const dwell = (at: number) => at - (0.75 / (4 * Math.PI)) * Math.sin(4 * Math.PI * at)

/** The colour at a point on the loop. 0 is cyan, 0.5 is pink, 1 is cyan again. */
export const toneAt = (at: number): Tone => TONES[wrapIndex(at)]

export const rgba = ({ r, g, b }: Tone, alpha: number) => `rgba(${r},${g},${b},${alpha.toFixed(3)})`

const LIGHT_SIZE = 96
const lights: (HTMLCanvasElement | undefined)[] = []

/**
 * A point of light: a white-hot centre and a tight coloured halo. Rendered once
 * per colour and stamped after that, which costs far less than `shadowBlur`.
 */
function lightSprite(at: number): HTMLCanvasElement {
  const index = wrapIndex(at)
  const cached = lights[index]
  if (cached) return cached

  const tone = TONES[index]
  const sprite = document.createElement('canvas')
  sprite.width = LIGHT_SIZE
  sprite.height = LIGHT_SIZE
  const ctx = sprite.getContext('2d')
  if (ctx) {
    const half = LIGHT_SIZE / 2
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half)
    gradient.addColorStop(0, rgba(mix(tone, WHITE, 0.9), 1))
    gradient.addColorStop(0.09, rgba(mix(tone, WHITE, 0.75), 1))
    gradient.addColorStop(0.15, rgba(tone, 0.85))
    gradient.addColorStop(0.28, rgba(tone, 0.3))
    gradient.addColorStop(0.55, rgba(tone, 0.08))
    gradient.addColorStop(1, rgba(tone, 0))
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, LIGHT_SIZE, LIGHT_SIZE)
  }
  lights[index] = sprite
  return sprite
}

/** Stamps a light. The caller owns `globalAlpha` and the composite mode. */
export function drawLight(ctx: CanvasRenderingContext2D, at: number, x: number, y: number, radius: number): void {
  ctx.drawImage(lightSprite(at), x - radius, y - radius, radius * 2, radius * 2)
}
