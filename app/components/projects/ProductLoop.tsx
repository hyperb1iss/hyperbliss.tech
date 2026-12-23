'use client'

// A short silent clip of a product at work, standing where its screenshot
// would. The still is what the server sends and what reduced motion keeps; the
// clip downloads only once it is on screen, fades in over the still, and
// rests while it is off screen. Anything that moves this long needs a way to
// stop it, hence the button.

import { useReducedMotion } from 'framer-motion'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { FiPause, FiPlay } from 'react-icons/fi'
import { useOnScreen } from '@/hooks/useOnScreen'
import { css } from '../../../styled-system/css'

const frameStyles = css`
  position: relative;
`

const clipStyles = css`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 1.4rem;
  opacity: 0;
  transition: opacity 400ms var(--ease-silk);

  &[data-started='true'] {
    opacity: 1;
  }
`

const toggleStyles = css`
  position: absolute;
  right: 1.4rem;
  bottom: 1.4rem;
  display: grid;
  place-items: center;
  width: 4.4rem;
  height: 4.4rem;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 50%;
  background: rgba(5, 3, 8, 0.72);
  color: #ffffff;
  font-size: 1.6rem;
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-silk);

  &:hover {
    background: rgba(5, 3, 8, 0.95);
  }

  &:focus-visible {
    outline: 2px solid var(--silk-circuit-cyan);
    outline-offset: 3px;
  }
`

interface ProductLoopProps {
  name: string
  /** Path under /media without an extension: the clip as .av1.mp4 and .mp4, its still as .webp. */
  src: string
  /** Describes the still. */
  alt: string
  priority?: boolean
}

export default function ProductLoop({ name, src, alt, priority = false }: ProductLoopProps) {
  const [frame, onScreen] = useOnScreen<HTMLDivElement>(false)
  const clip = useRef<HTMLVideoElement>(null)
  const reducedMotion = useReducedMotion()
  // The visitor's own choice, which outranks the motion preference both ways.
  const [choice, setChoice] = useState<'play' | 'pause' | null>(null)
  const [started, setStarted] = useState(false)
  const [ready, setReady] = useState(false)
  const wanted = choice ? choice === 'play' : !reducedMotion

  useEffect(() => {
    setReady(true)
    const video = clip.current
    if (!video) return
    if (!wanted || !onScreen) {
      video.pause()
      return
    }
    video.play().catch((error: unknown) => {
      // Refused outright (low power mode): offer the button. A play cut short
      // by our own pause rejects too, and needs nothing.
      if (error instanceof DOMException && error.name === 'NotAllowedError') setChoice('pause')
    })
  }, [wanted, onScreen])

  return (
    <div className={frameStyles} ref={frame}>
      <Image
        alt={alt}
        height={1000}
        priority={priority}
        sizes="(max-width: 1080px) 100vw, 640px"
        src={`${src}.webp`}
        width={1600}
      />
      <video
        aria-hidden="true"
        className={clipStyles}
        data-started={started}
        disablePictureInPicture={true}
        loop={true}
        muted={true}
        onPlaying={() => setStarted(true)}
        playsInline={true}
        preload="none"
        ref={clip}
        tabIndex={-1}
      >
        <source src={`${src}.av1.mp4`} type='video/mp4; codecs="av01.0.05M.10"' />
        <source src={`${src}.mp4`} type="video/mp4" />
      </video>
      {ready && (
        <button
          aria-label={wanted ? `Pause the ${name} clip` : `Play the ${name} clip`}
          className={toggleStyles}
          onClick={() => setChoice(wanted ? 'pause' : 'play')}
          type="button"
        >
          {wanted ? <FiPause aria-hidden="true" /> : <FiPlay aria-hidden="true" />}
        </button>
      )}
    </div>
  )
}
