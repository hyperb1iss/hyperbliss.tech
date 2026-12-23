// app/cyberscape/glitch.ts
//
// A rare signal shimmer over the finished frame: a pink and a cyan echo pulled
// apart sideways, a few thin slices nudged out of line, and one soft scanline.
// Canvas primitives only, so it stays on the GPU and on the palette.

const EVERY_SECONDS = [25, 45] as const
const DURATION_SECONDS = [0.1, 0.4] as const
const INTENSITY = [0.2, 0.55] as const
const MAX_OFFSET = 6
const SLICES = 3
const PINK = '#ff75d8'
const CYAN = '#00fff0'

const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low)

export interface Glitch {
  /** Fires on the next frame, for looking at it without the wait. */
  trigger: () => void
  /** Call once per frame after drawing. While `resting`, the wait does not count down. */
  apply: (ctx: CanvasRenderingContext2D, seconds: number, resting: boolean) => void
}

export function createGlitch(): Glitch {
  let wait = between(EVERY_SECONDS)
  let duration = 0
  let elapsed = 0
  let intensity = 0
  /** Slice rows are picked once per glitch, so they hold still instead of buzzing. */
  let slices: number[] = []
  let scratch: HTMLCanvasElement | null = null

  const echo = (ctx: CanvasRenderingContext2D, color: string, offset: number) => {
    const { canvas } = ctx
    scratch ??= document.createElement('canvas')
    if (scratch.width !== canvas.width || scratch.height !== canvas.height) {
      scratch.width = canvas.width
      scratch.height = canvas.height
    }
    const tint = scratch.getContext('2d')
    if (!tint) return
    tint.globalCompositeOperation = 'source-over'
    tint.clearRect(0, 0, scratch.width, scratch.height)
    tint.drawImage(canvas, 0, 0)
    tint.globalCompositeOperation = 'source-in'
    tint.fillStyle = color
    tint.fillRect(0, 0, scratch.width, scratch.height)
    ctx.drawImage(scratch, offset, 0)
  }

  const draw = (ctx: CanvasRenderingContext2D, strength: number, progress: number) => {
    const { width, height, clientWidth } = ctx.canvas
    if (width === 0 || height === 0) return
    const offset = MAX_OFFSET * strength * (width / Math.max(1, clientWidth || width))

    ctx.save()
    ctx.resetTransform()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.45 * strength
    echo(ctx, PINK, -offset)
    echo(ctx, CYAN, offset)

    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    const sliceHeight = Math.max(2, Math.round(height * 0.06))
    slices.forEach((row, i) => {
      const y = Math.floor(row * (height - sliceHeight))
      const shift = (row < 0.5 ? -1 : 1) * offset * (1.5 + i)
      ctx.drawImage(ctx.canvas, 0, y, width, sliceHeight, shift, y, width, sliceHeight)
    })

    const bandHeight = Math.max(4, height * 0.22)
    const bandY = progress * (height + bandHeight) - bandHeight
    const band = ctx.createLinearGradient(0, bandY, 0, bandY + bandHeight)
    band.addColorStop(0, 'rgba(0, 255, 240, 0)')
    band.addColorStop(0.5, 'rgba(0, 255, 240, 1)')
    band.addColorStop(1, 'rgba(0, 255, 240, 0)')
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.08 * strength
    ctx.fillStyle = band
    ctx.fillRect(0, bandY, width, bandHeight)
    ctx.restore()
  }

  return {
    apply: (ctx, seconds, resting) => {
      if (duration > 0) {
        elapsed += seconds
        if (elapsed >= duration) duration = 0
        else draw(ctx, Math.sin((elapsed / duration) * Math.PI) * intensity, elapsed / duration)
        return
      }
      if (resting) return
      wait -= seconds
      if (wait > 0) return
      wait = between(EVERY_SECONDS)
      duration = between(DURATION_SECONDS)
      intensity = between(INTENSITY)
      elapsed = 0
      slices = Array.from({ length: SLICES }, () => Math.random())
    },
    trigger: () => {
      duration = 0
      wait = 0
    },
  }
}
