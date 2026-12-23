// The mark: the shooting star from the logo, as pure math. One tapered arc and
// one four-pointed star, laid on whatever grid a surface has: LEDs, half blocks,
// or the squares of an SVG.

export type Rgb = readonly [r: number, g: number, b: number]
type Point = readonly [x: number, y: number]

const BRAND: readonly Rgb[] = [
  [128, 255, 234],
  [198, 92, 255],
  [255, 106, 193],
]

export const mix = ([r, g, b]: Rgb, [r2, g2, b2]: Rgb, t: number): Rgb => [
  Math.round(r + (r2 - r) * t),
  Math.round(g + (g2 - g) * t),
  Math.round(b + (b2 - b) * t),
]

/** The brand's cyan through violet to pink, or any other three colors, at 0 to 1. */
export const sweepAt = (t: number, stops: readonly Rgb[] = BRAND): Rgb =>
  t < 0.5 ? mix(stops[0], stops[1], t * 2) : mix(stops[1], stops[2], t * 2 - 1)

/** What one light shows: `sweep` picks its color, `level` dims it, `heat` burns it toward white. */
export const lightColor = (sweep: number, level: number, heat: number, stops?: readonly Rgb[]): Rgb =>
  mix(mix([0, 0, 0], sweepAt(sweep, stops), level), [255, 255, 255], heat)

export interface Light {
  /** 0 dark to 1 full, row by row. */
  level: Float32Array
  /** Where along the sweep: 0 at the tail's tip, 1 at the star. */
  sweep: Float32Array
  /** How far past its color toward white: the star, and the tail's lit edge. */
  heat: Float32Array
}

export interface Flight {
  /** How far along the arc the star has come, 0 to 1. */
  flown: number
  /** How far a pulse of light has run up the tail, 0 to 1, or null between pulses. */
  pulse: number | null
  /** The star's flare as it lands or takes a pulse in: 0 at rest to 1. */
  flare: number
}

const AT_REST: Flight = { flare: 0, flown: 1, pulse: null }

/** Rows the mark needs at a width of `cols`. */
export const cometRows = (cols: number) => Math.round(cols * 0.86)

const STEPS = 96

/** The tail swells from its tip, then holds until it meets the star. */
const swell = (t: number) => Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.5)

/**
 * How deep inside the star a light sits: 1 at its heart, 0 at its edge, less
 * outside. Four concave points, upright so they land on whole lights. A flare
 * throws the points out and leaves the body its size.
 */
const inStar = (dx: number, dy: number, reach: number, flare: number) => {
  const curve = 0.75 - 0.17 * flare
  const long = reach * (1 + 0.4 * flare)
  return 1 - (Math.abs(dx) / long) ** curve - (Math.abs(dy) / long) ** curve
}

/**
 * The mark on a grid `cols` wide. The slow part, finding where each light sits
 * beside the arc, is done here once; the function it returns lights a moment of
 * the flight and is cheap enough for every frame.
 */
export function createComet(cols: number): (flight?: Flight) => Light {
  const rows = cometRows(cols)
  const span = cols - 1
  const reach = Math.round(span * 0.25)
  const girth = span * 0.075
  // The star comes to rest on a whole light, so its points come out even.
  const tip: Point = [0, span * 0.85]
  const bend: Point = [span * 0.16, reach]
  const star: Point = [span - reach, reach]
  const along = (t: number): Point => {
    const u = 1 - t
    return [
      u * u * tip[0] + 2 * u * t * bend[0] + t * t * star[0],
      u * u * tip[1] + 2 * u * t * bend[1] + t * t * star[1],
    ]
  }

  const arc = Array.from({ length: STEPS + 1 }, (_, i) => along(i / STEPS))
  /** For each light in the tail, how far up it sits and which side of the curve it is on. */
  const tail = Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols
    const y = Math.floor(i / cols)
    let step = 0
    let nearest = Number.POSITIVE_INFINITY
    for (const [s, [px, py]] of arc.entries()) {
      const distance = Math.hypot(px - x, py - y)
      if (distance < nearest) [nearest, step] = [distance, s]
    }
    const at = step / STEPS
    const half = Math.max(0.5, girth * swell(at))
    if (nearest > half) return null
    const [px, py] = arc[step]
    return { at, outside: (Math.sign(px - x + py - y) * nearest) / half }
  })

  return ({ flare, flown, pulse } = AT_REST) => {
    const level = new Float32Array(cols * rows)
    const sweep = new Float32Array(cols * rows)
    const heat = new Float32Array(cols * rows)
    // From light to light, never between two, or its points blur.
    const [sx, sy] = along(flown).map(Math.round)
    for (let i = 0; i < level.length; i++) {
      const depth = inStar((i % cols) - sx, Math.floor(i / cols) - sy, reach, flare)
      if (depth > -0.02) {
        level[i] = 1
        sweep[i] = 1
        heat[i] = Math.min(0.95, 0.42 + depth * 1.1)
        continue
      }
      const part = tail[i]
      if (!part || part.at > flown) continue
      const lit = pulse === null ? 0 : Math.exp(-(((part.at - pulse) / 0.08) ** 2))
      sweep[i] = part.at * 0.82
      // The outside of the curve catches the light, the inside falls away.
      level[i] = Math.min(1, 0.8 + 0.12 * part.at + 0.2 * part.outside + 0.4 * lit)
      heat[i] = Math.min(1, 0.55 * lit + (part.outside > 0.55 ? 0.3 : 0))
    }
    return { heat, level, sweep }
  }
}

/** The mark as text, two lights to a character, for places without color. */
export function cometText(cols: number): string[] {
  const { level } = createComet(cols)()
  const lit = (x: number, y: number) => (level[y * cols + x] ?? 0) > 0
  return Array.from({ length: Math.ceil(cometRows(cols) / 2) }, (_, row) =>
    Array.from({ length: cols }, (_, x) => {
      const top = lit(x, row * 2)
      const bottom = lit(x, row * 2 + 1)
      return top && bottom ? '█' : top ? '▀' : bottom ? '▄' : ' '
    }).join(''),
  )
}
