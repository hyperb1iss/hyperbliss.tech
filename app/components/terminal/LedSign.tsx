// Text on an LED wall. Every lit cell rides one color wave (the led-wave
// keyframes in globals.css, offset per column and row) after switching on
// column by column, and any cell flashes white under the pointer and fades
// back, so the wall can be painted on. Colors come from the console theme.

import { useReducedMotion } from 'framer-motion'
import type { CSSProperties } from 'react'
import { useOnScreen } from '@/hooks/useOnScreen'
import { css } from '../../../styled-system/css'
import { ledCells, ledLines, ledText } from './led'

const stackStyles = css`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 0.6rem 0;
`

const wallStyles = css`
  display: grid;
  grid-template-columns: repeat(var(--cols), 1fr);
  gap: 2px;
  width: 100%;
  max-width: calc(var(--cols) * var(--cell, 1.3rem));

  @media (max-width: 640px) {
    gap: 1px;
  }
`

// A marquee: one long wall sliding right to left through its frame. The
// track is padded by the frame's width so the text enters from the right edge
// and leaves fully on the left (led-scroll in globals.css).
const frameStyles = css`
  overflow: hidden;
  padding: 0.6rem 0;
`

const trackStyles = css`
  display: flex;
  width: max-content;
  padding-left: 100%;
  animation: led-scroll var(--scroll-time, 12s) linear infinite;

  & > div {
    width: calc(var(--cols) * var(--cell, 1.1rem));
    max-width: none;
  }

  [data-live='false'] > & {
    animation-play-state: paused;
  }
`

const cellStyles = css`
  aspect-ratio: 1;
  border-radius: 1px;
  background: rgba(244, 240, 255, 0.06);
  /* The white flash is an inset shadow, so it can sit over the animated
     background: instant under the pointer, a slow fade once it leaves. */
  box-shadow: inset 0 0 0 0 #ffffff;
  transition: box-shadow 1.4s ease-out;

  &[data-lit='true'] {
    background-color: var(--led-1, #e135ff);
    animation:
      led-on 0.45s ease-out backwards,
      led-wave 5s linear infinite;
  }

  /* The wave repaints every lit cell each frame, so a sign scrolled out of
     the log holds its colors instead of animating where nobody can see. */
  [data-live='false'] &[data-lit='true'] {
    animation-play-state: running, paused;
  }

  @media (prefers-reduced-motion: reduce) {
    &[data-lit='true'] {
      animation: none;
    }
  }

  &:hover {
    box-shadow: inset 0 0 0 2rem #ffffff;
    transition-duration: 0s;
  }
`

interface LedSignProps {
  text: string
  /** Accessible name; defaults to the text itself. */
  label?: string
  /** Largest cell size, as a CSS length. Small signs (neofetch) pass less. */
  cell?: string
  /** Characters per line before the text wraps. */
  lineChars?: number
  /** One line sliding through its frame instead of wrapping. */
  scroll?: boolean
}

export default function LedSign({ text, label, cell, lineChars, scroll = false }: LedSignProps) {
  const [ref, onScreen] = useOnScreen<HTMLDivElement>()
  // A marquee is motion by definition; with reduced motion it wraps instead.
  const reducedMotion = useReducedMotion()
  const sliding = scroll && !reducedMotion
  const clean = ledText(text)
  const lines = sliding ? [clean].filter(Boolean) : ledLines(clean, lineChars)
  const walls = (
    <>
      {lines.map((line, lineIndex) => {
        const { cells, cols } = ledCells(line)
        return (
          <div
            className={wallStyles}
            key={`${lineIndex}-${line}`}
            style={{ '--cols': cols, ...(cell ? { '--cell': cell } : {}) } as CSSProperties}
          >
            {cells.map((c) => (
              <span
                className={cellStyles}
                data-lit={c.lit}
                key={c.id}
                style={
                  c.lit
                    ? {
                        animationDelay: `${(lineIndex * 0.12 + c.col * 0.012).toFixed(3)}s, ${-(c.col * 0.085 + c.row * 0.06).toFixed(3)}s`,
                      }
                    : undefined
                }
              />
            ))}
          </div>
        )
      })}
    </>
  )
  if (sliding) {
    // About eight cells a second, however long the text is.
    const seconds = Math.max(6, Math.round((clean.length * 6 + 40) / 8))
    return (
      <div aria-label={label ?? text} className={frameStyles} data-live={onScreen} ref={ref} role="img">
        <div className={trackStyles} style={{ '--scroll-time': `${seconds}s` } as CSSProperties}>
          {walls}
        </div>
      </div>
    )
  }
  return (
    <div aria-label={label ?? text} className={stackStyles} data-live={onScreen} ref={ref} role="img">
      {walls}
    </div>
  )
}
