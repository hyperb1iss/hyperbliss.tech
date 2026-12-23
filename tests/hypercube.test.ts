import { describe, expect, it } from 'vitest'
import { hypercube, hypercubeText, rasterize } from '@/lib/hypercube'

const PHASES = Array.from({ length: 24 }, (_, i) => i / 24)

describe('hypercube', () => {
  it('has 32 edges that stay inside the unit disc all the way round', () => {
    for (const phase of PHASES) {
      for (const yaw of [-0.7, 0, 0.7]) {
        const edges = hypercube(phase, yaw)
        expect(edges).toHaveLength(32)
        for (const { a, b } of edges) for (const p of [a, b]) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(1)
      }
    }
  })

  it('ends its turn on the picture it started with', () => {
    expect([...rasterize(hypercube(1), 45, true)].map((n) => n.toFixed(4))).toEqual(
      [...rasterize(hypercube(0), 45, true)].map((n) => n.toFixed(4)),
    )
  })

  it('is the same from either side', () => {
    const size = 45
    const grid = rasterize(hypercube(0), size, true)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) expect(grid[y * size + x]).toBeCloseTo(grid[y * size + size - 1 - x], 4)
    }
  })

  it('prints two lights to a character', () => {
    const rows = hypercubeText(45)
    expect(rows).toHaveLength(23)
    for (const row of rows) expect(row).toMatch(/^[ ▀▄█]*$/)
  })
})
