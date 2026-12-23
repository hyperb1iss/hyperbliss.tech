import { describe, expect, it } from 'vitest'
import { createSolidFrame, LAST_SOLID, type SolidFrame, shapeSolid } from '@/cyberscape/solids'

const point = (frame: SolidFrame, i: number) => Array.from(frame.positions.slice(i * 3, i * 3 + 3))
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const isSame = (a: number[], b: number[]) => distance(a, b) < 1e-4

/** What a viewer sees: coincident points merged, collapsed and faded edges gone. */
function visible(at: number) {
  const frame = shapeSolid(at, createSolidFrame())
  const corners: number[][] = []
  for (let i = 0; i < frame.vertexCount; i++) {
    const p = point(frame, i)
    if (frame.vertexWeights[i] > 0.01 && !corners.some((c) => isSame(c, p))) corners.push(p)
  }
  const lines: [number[], number[]][] = []
  frame.edges.forEach(([a, b], i) => {
    const [p, q] = [point(frame, a), point(frame, b)]
    if (frame.edgeWeights[i] < 0.01 || isSame(p, q)) return
    if (!lines.some(([r, s]) => (isSame(p, r) && isSame(q, s)) || (isSame(p, s) && isSame(q, r)))) lines.push([p, q])
  })
  return { corners, lines }
}

describe('solids', () => {
  // The cube's twelve sides are each drawn as two halves, which meet at a faded point.
  it.each([
    ['tetrahedron', 0, 4, 6],
    ['octahedron', 1, 6, 12],
    ['icosahedron', 2, 12, 30],
    ['cuboctahedron', 3, 12, 24],
    ['cube', 4, 8, 24],
    ['dodecahedron', 5, 20, 30],
  ])('draws a regular %s', (_name, at, corners, lines) => {
    const seen = visible(at)
    expect(seen.corners).toHaveLength(corners)
    expect(seen.lines).toHaveLength(lines)
    const lengths = seen.lines.map(([p, q]) => distance(p, q))
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(1e-4)
    for (const corner of seen.corners) expect(Math.hypot(...corner)).toBeCloseTo(1, 4)
  })

  it('turns one solid into the next without a jump', () => {
    // Compare the drawn outline either side of every small step, including the
    // joins where one family of points hands over to another.
    const nearest = (p: number[], others: number[][]) => Math.min(...others.map((o) => distance(p, o)))
    const step = 0.01
    for (let at = 0; at + step <= LAST_SOLID; at += step) {
      const before = visible(at).corners
      const after = visible(at + step).corners
      for (const p of before) expect(nearest(p, after)).toBeLessThan(0.06)
      for (const p of after) expect(nearest(p, before)).toBeLessThan(0.75)
    }
  })

  it('stays finite and inside its radius past either end of the path', () => {
    for (const at of [-1, 0.5, 2.5, 4.2, 9]) {
      const frame = shapeSolid(at, createSolidFrame())
      for (let i = 0; i < frame.vertexCount; i++) expect(Math.hypot(...point(frame, i))).toBeLessThanOrEqual(1.0001)
    }
  })
})
