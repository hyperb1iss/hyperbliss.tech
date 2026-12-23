import { describe, expect, it } from 'vitest'
import { flightAt } from '@/components/terminal/CometMark'
import { cometRows, cometText, createComet, lightColor } from '@/lib/comet'

const COLS = 33
const ROWS = cometRows(COLS)

describe('comet', () => {
  it('rests with its star whole and even on the grid', () => {
    const { sweep } = createComet(COLS)()
    const star = [...sweep.keys()].filter((i) => sweep[i] === 1).map((i) => [i % COLS, Math.floor(i / COLS)])
    const [cx, cy] = [24, 8]
    const reaches = star.map(([x, y]) => [x - cx, y - cy])
    // The same star turned a quarter is the same star, so no point is cut short.
    const turned = reaches.map(([x, y]) => [-y, x])
    expect(new Set(turned.map(String))).toEqual(new Set(reaches.map(String)))
    expect(Math.max(...reaches.flat())).toBe(8)
  })

  it('draws no tail ahead of the star', () => {
    const lit = (flown: number) =>
      createComet(COLS)({ flare: 0, flown, pulse: null }).sweep.filter((s) => s > 0 && s < 1).length
    expect(lit(0.3)).toBeGreaterThan(0)
    expect(lit(0.3)).toBeLessThan(lit(0.7))
    expect(lit(0.7)).toBeLessThan(lit(1))
  })

  it('only ever asks for colors that exist', () => {
    const comet = createComet(COLS)
    for (let ms = 0; ms < 6000; ms += 50) {
      const { heat, level, sweep } = comet(flightAt(ms))
      for (let i = 0; i < level.length; i++) {
        for (const channel of lightColor(sweep[i], level[i], heat[i])) {
          expect(channel >= 0 && channel <= 255).toBe(true)
        }
      }
    }
  })

  it('prints two lights to a character', () => {
    const rows = cometText(COLS)
    expect(rows).toHaveLength(Math.ceil(ROWS / 2))
    for (const row of rows) expect(row).toMatch(/^[ ▀▄█]{33}$/)
  })
})

describe('flightAt', () => {
  it('launches, lands with a flare, then sends pulses up the tail', () => {
    expect(flightAt(0)).toEqual({ flare: 0, flown: 0, pulse: null })
    expect(flightAt(720)).toMatchObject({ flare: 1, flown: 1 })
    expect(flightAt(720 + 420 + 450)).toEqual({ flare: 0, flown: 1, pulse: 0.5 })
  })
})
