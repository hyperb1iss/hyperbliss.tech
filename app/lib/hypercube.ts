// The mark: a hypercube turning through the fourth dimension. One piece of
// geometry drawn for whatever is looking at it: LEDs in the page's console,
// SVG in the browser's devtools, truecolor blocks for curl, plain characters
// in the page source. Pure math, so server, client and tests share a figure.

/** Coordinates sit in the unit disc; depth is 0 far to 1 near. */
export interface Point {
  x: number
  y: number
  depth: number
}

export interface Edge {
  a: Point
  b: Point
}

type Vec4 = [number, number, number, number]

const AXES = [0, 1, 2, 3] as const
const VERTICES: Vec4[] = Array.from(
  { length: 16 },
  (_, bits) => AXES.map((axis) => ((bits >> axis) & 1 ? 1 : -1)) as Vec4,
)
/** Two corners share an edge when they differ along exactly one axis. */
const EDGES: Array<[number, number]> = VERTICES.flatMap((_, i) =>
  AXES.filter((axis) => !((i >> axis) & 1)).map((axis): [number, number] => [i, i | (1 << axis)]),
)

// The isometric view: straight down a cube's long diagonal.
const YAW = Math.PI / 4
const TILT = Math.atan(Math.SQRT1_2)
// Where the eye sits. The near cube looms over the far one by the first; the
// second keeps parallel edges close to parallel.
const EYE_4D = 2.9
const EYE_3D = 9
/** Fits the whole turn inside the unit disc. */
const RADIUS = 1.95

function rotate(v: Vec4, from: number, to: number, angle: number): void {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const a = v[from]
  const b = v[to]
  v[from] = a * cos - b * sin
  v[to] = a * sin + b * cos
}

/**
 * The 32 edges at one moment of the turn, always in the same order. `phase`
 * runs 0 to 1 and wraps without a seam, because a quarter turn carries a
 * hypercube exactly onto itself. Turning on the vertical axis keeps left a
 * mirror of right all the way round; `yaw` (radians) walks around the figure
 * and breaks that.
 */
export function hypercube(phase: number, yaw = 0): Edge[] {
  const turn = (phase % 1) * (Math.PI / 2)
  const points = VERTICES.map((vertex): Point => {
    const v: Vec4 = [...vertex]
    rotate(v, 1, 3, turn)
    rotate(v, 0, 2, YAW + yaw)
    rotate(v, 1, 2, TILT)
    const near = 2 / (EYE_4D - v[3])
    const z = v[2] * near
    const scale = (near * EYE_3D) / (EYE_3D - z) / RADIUS
    return { depth: Math.min(1, Math.max(0, z / 3.8 + 0.5)), x: v[0] * scale, y: v[1] * scale }
  })
  return EDGES.map(([a, b]) => ({ a: points[a], b: points[b] }))
}

/**
 * Draw edges on a square grid of lights, row by row, each 0 (off) to 1. Near
 * edges burn brighter. `smooth` splits an edge that passes between two lights
 * across both, so a moving figure turns instead of snapping from cell to cell.
 */
export function rasterize(edges: readonly Edge[], size: number, smooth = false): Float32Array {
  const grid = new Float32Array(size * size)
  const put = (x: number, y: number, light: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    const i = y * size + x
    if (light > grid[i]) grid[i] = light
  }
  for (const { a, b } of edges) {
    const ax = (a.x * 0.5 + 0.5) * (size - 1)
    const ay = (a.y * 0.5 + 0.5) * (size - 1)
    const dx = (b.x * 0.5 + 0.5) * (size - 1) - ax
    const dy = (b.y * 0.5 + 0.5) * (size - 1) - ay
    const steep = Math.abs(dy) > Math.abs(dx)
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = ax + dx * t
      const y = ay + dy * t
      const light = 0.3 + 0.7 * (a.depth + (b.depth - a.depth) * t)
      if (!smooth) {
        put(Math.round(x), Math.round(y), light)
        continue
      }
      // Roots, because eyes read brightness on a curve: an even split at half
      // power each looks far dimmer than one light at full.
      const across = steep ? x : y
      const cell = Math.floor(across)
      const here = light * Math.sqrt(1 - (across - cell))
      const next = light * Math.sqrt(across - cell)
      if (steep) {
        put(cell, Math.round(y), here)
        put(cell + 1, Math.round(y), next)
      } else {
        put(Math.round(x), cell, here)
        put(Math.round(x), cell + 1, next)
      }
    }
  }
  return grid
}

/** The figure in half blocks: two lights to a character, `size` columns wide and square on screen. */
export function hypercubeText(size: number, phase = 0): string[] {
  const grid = rasterize(hypercube(phase), size)
  const lit = (x: number, y: number) => (grid[y * size + x] ?? 0) > 0
  return Array.from({ length: Math.ceil(size / 2) }, (_, row) =>
    Array.from({ length: size }, (_, x) => {
      const top = lit(x, row * 2)
      const bottom = lit(x, row * 2 + 1)
      return top ? (bottom ? '█' : '▀') : bottom ? '▄' : ' '
    })
      .join('')
      .trimEnd(),
  )
}
