import { useEffect, useRef, useState } from 'react'

/**
 * Whether the element is on screen, for motion that should rest when nobody can see it.
 * `initial` is the answer until the observer has one: false when being on screen costs
 * something, like a download.
 */
export function useOnScreen<T extends Element>(initial = true) {
  const ref = useRef<T>(null)
  const [onScreen, setOnScreen] = useState(initial)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, onScreen] as const
}
