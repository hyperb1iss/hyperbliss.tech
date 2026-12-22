// @vitest-environment node

import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import RegexNightmares from '@/components/lab/RegexNightmares'
import { REGEX_NIGHTMARES } from '@/lib/regex-nightmares/data'

it('serves every entry, visible, before any script runs', () => {
  const html = renderToString(<RegexNightmares />)

  for (const entry of REGEX_NIGHTMARES) {
    expect(html).toContain(`id="entry-${entry.id}"`)
  }
  expect(html).not.toMatch(/style="[^"]*opacity:0[;"]/)
})
