// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { NAV_ITEMS } from '@/lib/navigation'
import config from '../next.config.mjs'

describe('redirects', () => {
  it('makes every nav label work as an address', async () => {
    const sources = (await config.redirects()).map(({ source }) => source)

    for (const { href, label } of NAV_ITEMS) {
      const path = `/${label.toLowerCase()}`
      if (path === href) continue
      expect(sources, `${path} has no page and no redirect to ${href}`).toContain(`${path}/:slug*`)
    }
  })
})
