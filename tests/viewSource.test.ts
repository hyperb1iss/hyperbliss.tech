import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { sourceBanner } from '@/lib/viewSource'

describe('sourceBanner', () => {
  it('is the first thing in the page, exactly as drawn', () => {
    const banner = sourceBanner()
    const page = renderToStaticMarkup(createElement('html', { 'data-source': banner, lang: 'en' }))
    expect(page.startsWith(`<html data-source="${banner}" lang="en">`)).toBe(true)
  })

  it('is a picture, with no words in it', () => {
    expect(sourceBanner()).toMatch(/^[\s\u2580-\u259f]+$/)
  })
})
