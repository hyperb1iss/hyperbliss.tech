// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { GET } from '@/api/rss/route'
import { renderFeedHtml } from '@/lib/feedHtml'

const PAGE = 'https://hyperbliss.tech/blog/an-essay/'

describe('feed entry HTML', () => {
  it('converts markdown instead of passing it through', async () => {
    const html = await renderFeedHtml('## A heading\n\nSome **bold** text.', PAGE)
    expect(html).toContain('<h2>A heading</h2>')
    expect(html).toContain('<strong>bold</strong>')
  })

  it('turns a standalone image into a captioned figure with an absolute URL', async () => {
    const html = await renderFeedHtml("![[wide] A ring of panels](/images/blog/hero.webp 'The loop runs itself')", PAGE)
    expect(html).toBe(
      '<figure><img alt="A ring of panels" src="https://hyperbliss.tech/images/blog/hero.webp"><figcaption>The loop runs itself</figcaption></figure>',
    )
  })

  it('gives site links and in-page anchors an origin, and leaves outside links alone', async () => {
    const html = await renderFeedHtml('[a](/lab/) [b](#part-two) [c](https://example.com/x)', PAGE)
    expect(html).toContain('href="https://hyperbliss.tech/lab/"')
    expect(html).toContain(`href="${PAGE}#part-two"`)
    expect(html).toContain('href="https://example.com/x"')
  })

  it('links to the page in place of a diagram only the page can draw', async () => {
    const html = await renderFeedHtml('```mermaid\ngraph TD\n  A --> B\n```', PAGE)
    expect(html).not.toContain('graph TD')
    expect(html).toContain(`href="${PAGE}"`)
  })

  it('drops scripts and raw HTML', async () => {
    const html = await renderFeedHtml('before <script>alert(1)</script> after', PAGE)
    expect(html).not.toContain('<script')
  })
})

describe('the published feed', () => {
  it('carries rendered HTML and no site-relative URLs in any entry', async () => {
    const xml = await (await GET()).text()
    const entries = [...xml.matchAll(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/g)].map(
      (m) => m[1],
    )

    expect(entries.length).toBeGreaterThan(0)
    for (const entry of entries) {
      expect(entry).toMatch(/^\s*<(p|h2|figure)[ >]/)
      expect(entry).not.toMatch(/(?:src|href)="[/#]/)
      expect(entry).not.toMatch(/alt="\[/)
    }
  })
})
