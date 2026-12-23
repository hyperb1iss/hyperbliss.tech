// What someone sees first when they view the source. React cannot write an HTML
// comment, but it writes the attributes of <html> before anything else on the
// page, and an attribute may hold line breaks. So the picture is an attribute.
// Keep quotes, angle brackets and ampersands out of the text: they would arrive
// as entities.

import { COMMIT, REPO_URL } from './build'
import { BASE_URL, COMPANY_NAME, TAGLINE } from './company'
import { hypercubeText } from './hypercube'

const WIDTH = 45
const MARGIN = '   '

const host = new URL(BASE_URL).host

const LINES: ReadonlyArray<readonly [label: string, value: string]> = [
  ['source', `${REPO_URL.replace('https://', '')}${COMMIT ? ` @ ${COMMIT}` : ''}`],
  ['maps', 'on. Sources in your devtools has the TypeScript'],
  ['console', 'type hyperbliss'],
  ['shell', `press the backtick key, or curl -L ${host}`],
  ['agents', 'document.modelContext'],
]

/** The mark with the way in beside it, as neofetch would set them. */
export function sourceBanner(): string {
  const mark = hypercubeText(WIDTH)
  const label = Math.max(...LINES.map(([name]) => name.length)) + 2
  const beside = [COMPANY_NAME, TAGLINE, '', ...LINES.map(([name, value]) => `${name.padEnd(label)}${value}`)]
  const top = Math.floor((mark.length - beside.length) / 2)
  const rows = mark.map((row, i) => `${MARGIN}${row.padEnd(WIDTH + 5)}${beside[i - top] ?? ''}`.trimEnd())
  return `\n\n${rows.join('\n')}\n\n`
}
