import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ProductLoop from '@/components/projects/ProductLoop'

const motion = vi.hoisted(() => ({ reduced: false }))
vi.mock('framer-motion', async (original) => ({
  ...(await original<typeof import('framer-motion')>()),
  useReducedMotion: () => motion.reduced,
}))

let scrollTo: (onScreen: boolean) => void
const play = vi.fn(() => Promise.resolve())
const pause = vi.fn()

beforeEach(() => {
  motion.reduced = false
  play.mockReset().mockResolvedValue(undefined)
  pause.mockReset()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause)
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(notify: (entries: Array<{ isIntersecting: boolean }>) => void) {
        scrollTo = (isIntersecting) => act(() => notify([{ isIntersecting }]))
      }
      observe() {}
      disconnect() {}
    },
  )
})

const show = () => render(<ProductLoop alt="A wall of effects" name="Hypercolor" src="/media/hypercolor-loop" />)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ProductLoop', () => {
  it('shows the still and downloads nothing until it is on screen', () => {
    show()
    expect(screen.getByAltText('A wall of effects')).toBeInTheDocument()
    expect(document.querySelector('video')).toHaveAttribute('preload', 'none')
    expect(play).not.toHaveBeenCalled()

    scrollTo(true)
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('rests when it scrolls away', () => {
    show()
    scrollTo(true)
    pause.mockClear()
    scrollTo(false)
    expect(pause).toHaveBeenCalled()
  })

  it('stays paused across scrolling once the visitor pauses it', async () => {
    show()
    scrollTo(true)
    await userEvent.click(screen.getByRole('button', { name: 'Pause the Hypercolor clip' }))
    scrollTo(false)
    scrollTo(true)
    expect(play).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Play the Hypercolor clip' })).toBeInTheDocument()
  })

  it('keeps the still under reduced motion, and plays only when asked', async () => {
    motion.reduced = true
    show()
    scrollTo(true)
    expect(play).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Play the Hypercolor clip' }))
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('offers the button when the browser refuses to autoplay', async () => {
    show()
    play.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'))
    scrollTo(true)
    expect(await screen.findByRole('button', { name: 'Play the Hypercolor clip' })).toBeInTheDocument()
  })
})
