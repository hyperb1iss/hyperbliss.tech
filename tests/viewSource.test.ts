import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { sourceBanner } from '@/lib/viewSource'

describe('sourceBanner', () => {
  it('reaches the page exactly as written, with nothing escaped', () => {
    const banner = sourceBanner()
    const page = renderToStaticMarkup(createElement('html', { 'data-source': banner, lang: 'en' }))
    expect(page.startsWith(`<html data-source="${banner}" lang="en">`)).toBe(true)
  })

  it('points at the source and every other way in', () => {
    const banner = sourceBanner()
    for (const way of ['github.com/hyperb1iss/hyperbliss.tech', 'hyperbliss', 'curl -L', 'document.modelContext'])
      expect(banner).toContain(way)
  })
})
