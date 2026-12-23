import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initializeCyberScape, triggerCyberScapeAnimation } from '@/cyberscape/CyberScape'

/** A 2D context that accepts anything and counts the strokes. */
function fakeContext(canvas: HTMLCanvasElement) {
  const stroke = vi.fn()
  const context = new Proxy({ canvas, stroke } as Record<string | symbol, unknown>, {
    get: (target, key) => target[key] ?? (() => ({ addColorStop: () => {} })),
    set: (target, key, value) => {
      target[key] = value
      return true
    },
  })
  return { context, stroke }
}

describe('initializeCyberScape', () => {
  const nav = document.createElement('nav')
  const canvas = document.createElement('canvas')
  const { context, stroke } = fakeContext(canvas)
  let frames: FrameRequestCallback[] = []

  beforeEach(() => {
    frames = []
    stroke.mockClear()
    nav.append(canvas)
    document.body.append(nav)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => context as never)
    vi.spyOn(nav, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1440, 110))
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames = []
    })
    vi.stubGlobal(
      'Path2D',
      class {
        moveTo() {}
        lineTo() {}
      },
    )
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('draws one settled picture and never animates when motion is reduced', () => {
    const stop = initializeCyberScape(canvas, nav, { still: true })
    expect(stroke).toHaveBeenCalled()
    expect(frames).toHaveLength(0)
    const strokes = stroke.mock.calls.length
    triggerCyberScapeAnimation(100, 50)
    expect(stroke).toHaveBeenCalledTimes(strokes)
    stop()
  })

  describe('when frames run slow', () => {
    let clock = 0
    let stop = () => {}

    /** Runs frames that take as long as `cost` says for the resolution being drawn. */
    const play = (seconds: number, cost: () => number) => {
      for (const end = clock + seconds * 1000; clock < end; ) {
        clock += cost()
        for (const frame of frames.splice(0)) frame(clock)
      }
    }

    beforeEach(() => {
      clock = 0
      vi.spyOn(performance, 'now').mockImplementation(() => clock)
      vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8)
      vi.stubGlobal('devicePixelRatio', 2)
      stop = initializeCyberScape(canvas, nav)
      expect(canvas.width).toBe(2880)
    })
    afterEach(() => stop())

    it('stays sharp at 60fps', () => {
      play(10, () => 16.7)
      expect(canvas.width).toBe(2880)
    })

    it('steps down as far as it takes, and stays there', () => {
      // The first step down saves work but still misses every other refresh
      play(30, () => (canvas.width > 2000 ? 33.4 : 16.7))
      expect(canvas.width).toBe(1440)
    })

    it('goes back to the sharp picture when the browser is capping the rate', () => {
      play(4, () => 33.4)
      expect(canvas.width).toBe(2160)
      play(30, () => 33.4)
      expect(canvas.width).toBe(2880)
    })
  })

  it('animates until it is stopped, then lets go of everything', () => {
    const stop = initializeCyberScape(canvas, nav)
    expect(frames).toHaveLength(1)
    frames[0](16)
    expect(frames).toHaveLength(2)
    expect(window.cyberScapePerformance).toBeTypeOf('function')

    stop()
    expect(frames).toHaveLength(0)
    expect(window.cyberScapePerformance).toBeUndefined()
    expect(() => triggerCyberScapeAnimation(100, 50)).not.toThrow()
  })
})
