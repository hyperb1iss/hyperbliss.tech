import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toneAt } from '@/cyberscape/palette'
import {
  type Band,
  changeSolid,
  colorOf,
  createScene,
  type Light,
  linkSlack,
  populate,
  resizeScene,
  type Scene,
  stepScene,
  strike,
} from '@/cyberscape/scene'

const LOGO = { height: 56, left: 56, top: 26, width: 310 }
const NAV = { height: 40, left: 1130, top: 34, width: 290 }
const DESKTOP: Band = { height: 110, width: 1440, zones: [LOGO, NAV] }
const PHONE: Band = { height: 96, width: 390, zones: [] }

const run = (scene: Scene, seconds: number, hz = 60) => {
  for (let i = 0; i < Math.round(seconds * hz); i++) stepScene(scene, 1 / hz)
}
const free = (scene: Scene) => scene.lights.filter((light) => !light.solid && !light.leaving)
const solidLights = (scene: Scene) => scene.lights.filter((light) => light.solid && !light.leaving)
const solids = (scene: Scene) => solidLights(scene).flatMap((light) => light.solid ?? [])

describe('CyberScape scene', () => {
  // The same run every time, so a failure means the code changed
  beforeEach(() => {
    let seed = 7
    vi.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('keeps the same number of lights on stage for minutes, all with real positions', () => {
    const scene = createScene(DESKTOP)
    const count = free(scene).length
    for (let minute = 0; minute < 3; minute++) {
      run(scene, 60, 30)
      expect(free(scene)).toHaveLength(count)
      expect(solids(scene)).toHaveLength(5)
      for (const light of scene.lights) {
        expect(Number.isFinite(light.sx + light.sy + light.life + light.heat)).toBe(true)
        if (light.solid) continue
        // They wrap 90px out; a shove can carry one a hair further first
        expect(light.x).toBeGreaterThan(-95)
        expect(light.x).toBeLessThan(DESKTOP.width + 95)
      }
    }
  })

  it('moves the same distance at 30Hz and 120Hz', () => {
    const slow = createScene(DESKTOP)
    const fast: Scene = structuredClone(slow)
    run(slow, 4, 30)
    run(fast, 4, 120)
    const drift = free(slow).map((light, i) => {
      const twin = free(fast)[i]
      return Math.hypot(light.x - twin.x, light.y - twin.y)
    })
    drift.sort((a, b) => a - b)
    expect(drift[Math.floor(drift.length * 0.9)]).toBeLessThan(3)
  })

  it('never crosses two links', () => {
    const scene = createScene(DESKTOP)
    const side = (a: Light, b: Light, c: Light) =>
      Math.sign((b.sx - a.sx) * (c.sy - a.sy) - (b.sy - a.sy) * (c.sx - a.sx))
    for (let i = 0; i < 6; i++) {
      run(scene, 2, 30)
      const links = [...scene.links.values()].filter((link) => link.wanted)
      expect(links.length).toBeGreaterThan(10)
      for (const [n, { a, b }] of links.entries()) {
        for (const { a: c, b: d } of links.slice(n + 1)) {
          if (a === c || a === d || b === c || b === d) continue
          const crosses = side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)
          expect(crosses).toBe(false)
        }
      }
    }
  })

  it('only sends pulses along links that can be seen', () => {
    const scene = createScene(DESKTOP)
    // Thin the field out, so plenty of links are stretched nearly to nothing
    scene.density = 0.5
    populate(scene)
    const known = new Set<object>()
    for (let i = 0; i < 60 * 30; i++) {
      stepScene(scene, 1 / 60)
      for (const pulse of scene.pulses) {
        if (known.has(pulse)) continue
        known.add(pulse)
        expect(linkSlack(pulse.link)).toBeGreaterThan(0.3)
      }
    }
    expect(known.size).toBeGreaterThan(15)
  })

  it('keeps lights out from behind the logo and the nav', () => {
    const scene = createScene(DESKTOP)
    run(scene, 8)
    for (const zone of DESKTOP.zones) {
      const behind = free(scene).filter(
        ({ x, y }) => x > zone.left && x < zone.left + zone.width && y > zone.top && y < zone.top + zone.height,
      )
      // One may be on its way through; a crowd means the words are not being avoided
      expect(behind.length).toBeLessThanOrEqual(1)
    }
  })

  it('changes every solid a wave passes through', () => {
    const scene = createScene(DESKTOP)
    run(scene, 2)
    // Let nothing but the wave reach them: a solid already changing ignores it
    scene.pulses = []
    scene.untilPulse = Number.POSITIVE_INFINITY
    for (const solid of solids(scene)) solid.changing = 1
    const before = solids(scene).map((solid) => solid.to)
    strike(scene, 700, 50)
    run(scene, 1.6)
    expect(scene.waves).toHaveLength(0)
    solids(scene).forEach((solid, i) => {
      expect(Math.abs(solid.to - before[i])).toBe(1)
    })
  })

  it('sends every solid travelling, nearer and further as it goes', () => {
    const scene = createScene(DESKTOP)
    const paths = solidLights(scene).map((light) => ({ depths: [light.depth], light, travelled: 0, x: light.x }))
    for (let i = 0; i < 30 * 30; i++) {
      stepScene(scene, 1 / 30)
      for (const path of paths) {
        const moved = Math.abs(path.light.x - path.x)
        // A jump is one leaving by one side and coming back in by the other
        if (moved < 100) path.travelled += moved
        path.x = path.light.x
        path.depths.push(path.light.depth)
      }
    }
    for (const { depths, travelled } of paths) {
      expect(travelled).toBeGreaterThan(400)
      expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(0.6)
    }
  })

  it('always shows cyan, pink and purple together, however long it runs', () => {
    const scene = createScene(DESKTOP)
    for (let i = 0; i < 40; i++) {
      run(scene, 2, 30)
      const seen = { cyan: 0, pink: 0, purple: 0 }
      const shown = scene.lights.filter((light) => light.sx > 0 && light.sx < DESKTOP.width)
      for (const light of shown) {
        const { r } = toneAt(colorOf(scene, light.hue))
        if (r < 90) seen.cyan++
        else if (r > 225) seen.pink++
        else seen.purple++
      }
      for (const count of Object.values(seen)) expect(count / shown.length).toBeGreaterThan(0.12)
    }
  })

  it('bounces two solids that meet: both change and turn back, once', () => {
    const scene = createScene(PHONE)
    run(scene, 1)
    const [a, b] = solidLights(scene)
    const [solidA, solidB] = solids(scene)
    Object.assign(a, { x: 180, y: 48 })
    Object.assign(b, { x: 200, y: 48 })
    Object.assign(solidA, { changing: 1, direction: 1, phase: 0 })
    Object.assign(solidB, { changing: 1, direction: -1, phase: 0, swing: solidA.swing })
    const before = [solidA.to, solidB.to]
    stepScene(scene, 1 / 60)
    expect([solidA.direction, solidB.direction]).toEqual([-1, 1])
    expect(Math.abs(solidA.to - before[0])).toBe(1)
    expect(Math.abs(solidB.to - before[1])).toBe(1)

    const pushed = a.pushX
    stepScene(scene, 1 / 60)
    expect(Math.abs(a.pushX)).toBeLessThan(Math.abs(pushed))
  })

  describe('the pointer and the solids', () => {
    /** How far each solid ends up from where it would have been if left alone. */
    const strayed = (disturb: (scene: Scene) => void) => {
      const scene = createScene(DESKTOP)
      run(scene, 2)
      const alone = structuredClone(scene)
      disturb(scene)
      run(scene, 1.5)
      while (alone.clock < scene.clock - 0.001) stepScene(alone, 1 / 60)
      const wrap = DESKTOP.width + 100
      return solidLights(scene).map((light, i) => {
        const gap = Math.abs(light.x - solidLights(alone)[i].x)
        return Math.min(gap, Math.abs(gap - wrap))
      })
    }

    it('spins a solid it brushes past instead of throwing it', () => {
      const spins: number[] = []
      const distances = strayed((scene) => {
        // Three hard swipes across the whole band, a tenth of a second each
        for (let step = 0; step < 18; step++) {
          const along = (step % 6) / 6
          const x = DESKTOP.width * (Math.floor(step / 6) % 2 ? 1 - along : along)
          Object.assign(scene.pointer, { flickX: x - scene.pointer.x, over: true, x, y: 55 })
          stepScene(scene, 1 / 60)
          spins.push(...solids(scene).map((solid) => Math.abs(solid.tumbleY)))
        }
        scene.pointer.over = false
      })
      expect(Math.max(...spins)).toBeGreaterThan(3)
      for (const distance of distances) expect(distance).toBeLessThan(50)
    })

    it('does not send them off the page with a few clicks', () => {
      const before: number[] = []
      const distances = strayed((scene) => {
        before.push(...solids(scene).map((solid) => solid.direction))
        for (let i = 0; i < 10; i++) {
          strike(scene, 720, 55)
          run(scene, 0.1)
        }
      })
      expect(before).toHaveLength(5)
      for (const distance of distances) expect(distance).toBeLessThan(75)
    })

    it('makes them linger nearby', () => {
      const scene = createScene(DESKTOP)
      const [light] = solidLights(scene)
      Object.assign(light, { x: 700, y: 55 })
      Object.assign(scene.pointer, { over: true, x: 700, y: 55 })
      run(scene, 4)
      expect(Math.abs(light.x - 700)).toBeLessThan(90)
    })
  })

  it('turns a solid around at the end of the path instead of running off it', () => {
    const scene = createScene(DESKTOP)
    const [solid] = solids(scene)
    const seen = new Set<number>()
    for (let i = 0; i < 24; i++) {
      solid.changing = 1
      changeSolid(solid)
      seen.add(solid.to)
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('settles down when nobody is there and wakes when they return', () => {
    const scene = createScene(DESKTOP)
    run(scene, 19, 30)
    expect(scene.energy).toBeGreaterThan(0.95)
    run(scene, 14, 30)
    expect(scene.energy).toBeLessThan(0.7)
    scene.idleFor = 0
    run(scene, 6, 30)
    expect(scene.energy).toBeGreaterThan(0.9)
  })

  it('refits when the console opens, and when a window shrinks to a phone', () => {
    const scene = createScene(DESKTOP)
    run(scene, 2)
    const closed = free(scene).length
    resizeScene(scene, { ...DESKTOP, height: 200 })
    expect(free(scene).length).toBeGreaterThan(closed)
    resizeScene(scene, DESKTOP)
    run(scene, 1)
    expect(free(scene)).toHaveLength(closed)

    resizeScene(scene, PHONE)
    run(scene, 1)
    expect(solids(scene)).toHaveLength(2)
  })
})
