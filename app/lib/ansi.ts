// The site for people who curl it: truecolor escapes, the mark in half blocks,
// and the same files the console serves, set for a terminal.

import { COMMIT, REPO_URL } from './build'
import { BASE_URL, CONTACT_EMAIL, TAGLINE } from './company'
import { hypercube, rasterize } from './hypercube'
import type { Broadcast, ContentKind, Manifest, ManifestEntry } from './terminal/types'

type Rgb = readonly [number, number, number]

const CYAN: Rgb = [128, 255, 234]
const VIOLET: Rgb = [198, 92, 255]
const PINK: Rgb = [255, 106, 193]
const LILAC: Rgb = [195, 179, 255]
const DIM: Rgb = [143, 134, 163]

const RESET = '\x1b[0m'
const fg = ([r, g, b]: Rgb) => `\x1b[38;2;${r};${g};${b}m`
const bg = ([r, g, b]: Rgb) => `\x1b[48;2;${r};${g};${b}m`
const paint = (color: Rgb, text: string) => `${fg(color)}${text}${RESET}`
const bold = (text: string) => `\x1b[1m${text}\x1b[22m`

/**
 * Text from outside this file: a page's body, a release's name, the path in a
 * request. A terminal acts on control characters, C1 included, so none survive.
 */
// biome-ignore lint/suspicious/noControlCharactersInRegex: stripping control characters is the purpose
const plain = (text: string) => text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as never

/** The brand sweep, 0 to 1 across. */
const sweep = (t: number): Rgb => (t < 0.5 ? mix(CYAN, VIOLET, t * 2) : mix(VIOLET, PINK, t * 2 - 1))

const sweepText = (text: string) =>
  `${[...text].map((ch, i) => fg(sweep(i / Math.max(1, text.length - 1))) + ch).join('')}${RESET}`

/** The mark, two lights to a character: the upper is the ink, the lower the paper. */
export function ansiCube(size: number, phase = 0): string[] {
  const grid = rasterize(hypercube(phase), size)
  const light = (x: number, y: number): Rgb | null => {
    const level = grid[y * size + x] ?? 0
    return level > 0 ? mix([0, 0, 0], sweep(x / (size - 1)), Math.sqrt(level)) : null
  }
  return Array.from({ length: Math.ceil(size / 2) }, (_, row) =>
    Array.from({ length: size }, (_, x) => {
      const top = light(x, row * 2)
      const bottom = light(x, row * 2 + 1)
      if (top && bottom) return `${fg(top)}${bg(bottom)}▀${RESET}`
      if (top) return `${fg(top)}▀${RESET}`
      return bottom ? `${fg(bottom)}▄${RESET}` : ' '
    }).join(''),
  )
}

const url = (href: string | null) => new URL(href ?? '/', BASE_URL).href.replace(/\/$/, '')

/** Printed width: what is left once the escapes are gone. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching our own escapes
const width = (text: string) => [...text.replace(/\x1b\[[\d;]*m/g, '')].length

/** Fold at spaces to `limit` columns. A style left open carries over the fold, as terminals do. */
function wrap(text: string, limit: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && width(line) + 1 + width(word) > limit) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  return [...lines, line]
}

/** The width every page is set to, because a server cannot ask how wide yours is. */
export const COLUMNS = 80
const LABEL = 9

/** A label with its value beside it, folded under itself when long. */
const row = (label: string, value: string, limit: number) =>
  wrap(value, limit - LABEL).map((line, i) => `${paint(PINK, (i === 0 ? label : '').padEnd(LABEL))}${line}`)

/** `curl hyperbliss.tech`: the mark, with what is new beside it. */
export function homeCard({ broadcast: b }: { broadcast: Broadcast }): string {
  const size = 31
  const room = COLUMNS - size - 3
  const { host } = new URL(BASE_URL)
  const path = (href: string) => paint(DIM, href.replace(/\/$/, ''))
  const beside = [
    `${paint(CYAN, bold('guest'))}${paint(DIM, '@')}${paint(PINK, bold(host))}`,
    sweepText(TAGLINE),
    '',
    ...(b.latestShip ? row('release', plain(`${b.latestShip.project} v${b.latestShip.version}`), room) : []),
    ...(b.latestPost ? row('essay', plain(b.latestPost.title), room) : []),
    ...b.flagships.flatMap((f, i) => row(i === 0 ? 'products' : '', `${f.title.padEnd(11)}${path(f.href)}`, room)),
    '',
    ...row('source', REPO_URL.replace('https://', ''), room),
    ...(COMMIT ? row('commit', COMMIT, room) : []),
    ...row('email', CONTACT_EMAIL, room),
    '',
    ...row('more', `curl -L ${host}/blog`, room),
    ...row('', paint(DIM, '/projects /lab /about /resume'), room),
  ]
  const mark = ansiCube(size)
  const height = Math.max(mark.length, beside.length)
  const from = (rows: string[]) => Math.floor((height - rows.length) / 2)
  const lines = Array.from({ length: height }, (_, i) =>
    ` ${mark[i - from(mark)] ?? ' '.repeat(size)}  ${beside[i - from(beside)] ?? ''}`.trimEnd(),
  )
  return `\n${lines.join('\n')}\n\n`
}

/** `curl hyperbliss.tech/blog`: a section, one entry to a line. */
export function listCard(title: string, entries: readonly ManifestEntry[]): string {
  const lines = entries.map((entry) => {
    const note = entry.latestVersion ? `v${entry.latestVersion}` : (entry.date ?? '')
    return `  ${paint(CYAN, plain(entry.title))}\n  ${note ? `${paint(LILAC, note)}  ` : ''}${paint(DIM, url(entry.href))}`
  })
  return `\n  ${bold(sweepText(title))}\n\n${lines.join('\n\n')}\n\n`
}

const inline = (line: string) =>
  line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt: string) => (alt ? paint(DIM, `[${alt}]`) : ''))
    .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, (_, label: string, href: string) => {
      const target = href.startsWith('/') ? url(href) : href
      return `${paint(CYAN, label)} ${paint(DIM, `(${target})`)}`
    })
    .replace(/\*\*([^*]+)\*\*/g, (_, text: string) => bold(text))
    .replace(/`([^`]+)`/g, (_, code: string) => paint(LILAC, code))

/** A markdown file with its structure lit. Light on purpose: `| less -R` and grep still work. */
export function markdownCard(source: string, title: string): string {
  let fenced = false
  const body = plain(source)
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .trim()
  // Most files keep their title in the frontmatter, which just went.
  const lines = (body.startsWith('# ') ? body : `# ${title}\n\n${body}`).split('\n').flatMap((line) => {
    if (/^\s*```/.test(line)) {
      fenced = !fenced
      return paint(DIM, line)
    }
    if (fenced) return paint(LILAC, line)
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) return bold(heading[1].length < 3 ? sweepText(heading[2]) : paint(PINK, heading[2]))
    const item = /^(\s*)[-*]\s+(.*)$/.exec(line)
    if (item) {
      const indent = item[1].length + 2
      return wrap(inline(item[2]), COLUMNS - indent).map(
        (folded, i) => `${i === 0 ? `${item[1]}${paint(PINK, '•')} ` : ' '.repeat(indent)}${folded}`,
      )
    }
    if (line.startsWith('>'))
      return wrap(line.replace(/^>\s?/, ''), COLUMNS - 2).map((folded) => paint(DIM, `│ ${folded}`))
    return wrap(inline(line), COLUMNS)
  })
  return `\n${lines.join('\n').trim()}\n\n`
}

const SECTIONS: Record<string, { kind: ContentKind; title: string }> = {
  blog: { kind: 'post', title: 'Blog' },
  lab: { kind: 'lab', title: 'Lab' },
  projects: { kind: 'project', title: 'Projects' },
}

/** What a terminal is told about a path with nothing on it. */
export const missingPage = (path: readonly string[]) => `nothing at /${plain(path.join('/'))}\n`

/** The page a terminal gets for a path, or null when nothing lives there. */
export async function ansiPage(
  path: readonly string[],
  data: { manifest: Manifest; broadcast: Broadcast },
  readBody: (path: string) => Promise<string | undefined>,
): Promise<string | null> {
  if (path.length === 0) return homeCard(data)
  const section = path.length === 1 && Object.hasOwn(SECTIONS, path[0]) ? SECTIONS[path[0]] : undefined
  if (section) {
    return listCard(
      section.title,
      data.manifest.entries.filter((entry) => entry.kind === section.kind),
    )
  }
  const entry = data.manifest.entries.find((candidate) => candidate.href === `/${path.join('/')}/`)
  const body = entry && (await readBody(entry.path))
  return body ? markdownCard(body, entry.title) : null
}
