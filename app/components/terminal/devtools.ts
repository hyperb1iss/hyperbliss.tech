// The site, from the browser's own console: a greeting with the mark turning
// in it, and `window.hyperbliss`, which reaches the same shell, files and tools
// as the console on the page.

import { COMMIT, SOURCE_URL } from '@/lib/build'
import { cometRows, cometText, createComet, lightColor, sweepAt } from '@/lib/comet'
import { BASE_URL, TAGLINE } from '@/lib/company'
import { activate } from '@/lib/hyperspace'
import type { ContentKind, Manifest } from '@/lib/terminal/types'
import { ledCells, ledLines, ledText } from './led'
import { type BootEvent, bootTimeline } from './machine'
import type { ExecShell } from './shell'
import type { AgentTool } from './webmcp'

// ── Pictures ─────────────────────────────────────────────────────────────────
// The devtools console styles text with a slice of CSS that allows data: URLs
// as backgrounds, and an SVG in one keeps animating there.

const STOPS = [0, 0.5, 1].map((t) => `rgb(${sweepAt(t).join(' ')})`)
const VOID = '#08050f'

/** The brand colors across `width`, measured from wherever the shape using it starts. */
const gradient = (id: string, width: number) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="${width}">${STOPS.map(
    (color, i) => `<stop offset="${i / (STOPS.length - 1)}" stop-color="${color}"/>`,
  ).join('')}</linearGradient>`

/** The mark in lit squares, `cell` px each: light runs up the tail and the star takes it, unless `still`. */
export function cometSvg(cols: number, cell: number, still: boolean): string {
  const { heat, level, sweep } = createComet(cols)()
  const lights = Array.from(level.keys()).filter((i) => level[i] > 0)
  const at = (i: number) => [(i % cols) * cell, Math.floor(i / cols) * cell]
  const squares = (part: number[]) =>
    part
      .map((i) => {
        const [x, y] = at(i)
        const fill = lightColor(sweep[i], level[i], heat[i]).join(' ')
        return `<rect x="${x}" y="${y}" width="${cell - 1}" height="${cell - 1}" fill="rgb(${fill})"/>`
      })
      .join('')
  const tail = lights.filter((i) => sweep[i] < 1)
  const star = lights.filter((i) => sweep[i] === 1)
  if (still) return squares(lights)

  const [width, height] = [cols * cell, cometRows(cols) * cell]
  const [left, top] = at(star.reduce((best, i) => (heat[i] > heat[best] ? i : best)))
  const center = `${left + cell / 2} ${top + cell / 2}`
  const outline = tail.map((i) => `M${at(i).join(' ')}h${cell - 1}v${cell - 1}h${1 - cell}z`).join('')
  const timing = 'dur="2.4s" repeatCount="indefinite"'
  return (
    `<linearGradient id="p" gradientUnits="userSpaceOnUse" x1="0" y1="${height}" x2="${width * 0.22}" y2="${height * 0.78}">` +
    '<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>' +
    `<animateTransform attributeName="gradientTransform" type="translate" ${timing} keyTimes="0;.4;1" values="${-width * 0.25} ${height * 0.25};${width * 0.7} ${-height * 0.7};${width * 0.7} ${-height * 0.7}"/></linearGradient>` +
    `${squares(tail)}<path d="${outline}" fill="url(#p)"/>` +
    `<g transform="translate(${center})"><g><animateTransform attributeName="transform" type="scale" ${timing} keyTimes="0;.34;.39;.6;1" values="1;1;1.2;1;1"/>` +
    `<g transform="translate(${-(left + cell / 2)} ${-(top + cell / 2)})">${squares(star)}</g></g></g>`
  )
}

/** A line set in the LED face, `cell` px to a light. */
function signSvg(line: string, cell: number, unlit: boolean): string {
  return ledCells(line)
    .cells.filter((c) => c.lit || unlit)
    .map(
      (c) =>
        `<rect x="${c.col * cell}" y="${c.row * cell}" width="${cell - 1}" height="${cell - 1}"${c.lit ? '' : ' fill="#f4f0ff" opacity=".07"'}/>`,
    )
    .join('')
}

const svg = (width: number, height: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" rx="10" fill="${VOID}"/>${body}</svg>`

/**
 * Print a picture: one blank character padded out to size, with the SVG behind
 * it. All the height is padding, because the console sets styled text as an
 * inline block and would add any line height on top.
 */
function picture(width: number, height: number, body: string): void {
  const url = `data:image/svg+xml;base64,${btoa(svg(width, height, body))}`
  console.log(
    '%c\u00a0',
    `background:url("${url}") no-repeat;background-size:${width}px ${height}px;display:inline-block;font-size:1px;line-height:1px;padding:${height / 2}px ${width / 2}px`,
  )
}

/** Only Chromium's devtools are known to draw backgrounds; the rest get the text cut of the figure. */
const drawsPictures = () => 'userAgentData' in navigator

// ── The greeting ─────────────────────────────────────────────────────────────

const CODE = `color:${STOPS[0]};background:${VOID};padding:2px 8px;border-radius:4px;font-family:ui-monospace,Menlo,monospace`
const PLAIN = 'font-family:ui-monospace,Menlo,monospace;color:inherit'

const EXAMPLES: Array<[code: string, what: string]> = [
  ["hyperbliss.run('neofetch')", 'any command, in the console on the page'],
  ['hyperbliss.sh`grep -ril rust /projects | head`', 'the same files, piped right here'],
  ["hyperbliss.tools.search_content({ query: 'led' })", 'what a browser agent can call'],
  ["hyperbliss.led('hello <3')", 'a sign'],
  ['hyperbliss.activate()', 'hyperspace'],
]

export function greet(): void {
  if (drawsPictures()) {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const mark = `<g transform="translate(18 14)">${cometSvg(33, 4, still)}</g>`
    const word = `${gradient('w', 300)}<g fill="url(#w)" transform="translate(172 48)">${signSvg('HYPERBLISS', 5, false)}</g>`
    const tag = `<text x="172" y="108" fill="#d6cfe6" font-family="ui-monospace,Menlo,monospace" font-size="14">${TAGLINE}</text>`
    picture(490, 140, mark + word + tag)
  } else {
    console.log(`%c${cometText(33).join('\n')}\n\n${TAGLINE}`, `color:${STOPS[1]};line-height:1`)
  }
  for (const [code, what] of EXAMPLES) console.log(`%c${code}%c  ${what}`, CODE, PLAIN)
  console.log(`%csource maps are on, so Sources has the real TypeScript%c  ${SOURCE_URL}`, PLAIN, PLAIN)
}

// ── window.hyperbliss ────────────────────────────────────────────────────────

/** Outputs somebody is waiting on. Kept off the promise, which the console prints. */
const claimed = new WeakSet<Promise<string>>()

/**
 * Text on its way. Left alone it prints itself when it lands, so a bare call
 * reads like a shell; awaited, it hands the text over and stays quiet.
 */
class Output extends Promise<string> {
  static get [Symbol.species]() {
    return Promise
  }

  // biome-ignore lint/suspicious/noThenProperty: overriding a real Promise's then is the point
  override then<A = string, B = never>(
    ok?: ((value: string) => A | PromiseLike<A>) | null,
    no?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    claimed.add(this)
    return super.then(ok, no)
  }

  static from(text: Promise<string>): Output {
    const output = new Output((resolve, reject) => text.then(resolve, reject))
    // `await` claims it a few microtasks after the call, so look once those are done.
    const unclaimed = (print: () => void) => setTimeout(() => !claimed.has(output) && print())
    Promise.prototype.then.call(
      output,
      (value) => unclaimed(() => value && console.log(value)),
      (reason) => unclaimed(() => console.error(reason instanceof Error ? reason.message : reason)),
    )
    return output
  }
}

/** Single-quote a value for the shell, so an interpolated one is always one word. */
const quote = (value: unknown) => `'${String(value).replaceAll("'", `'\\''`)}'`

/** `sh` takes a template (values are quoted) or a plain string (run as is). */
export function shellLine(input: string | TemplateStringsArray, values: unknown[]): string {
  if (typeof input === 'string') return input
  return input.raw.reduce((line, part, i) => line + quote(values[i - 1]) + part)
}

export interface DevtoolsDeps {
  manifest: Manifest
  tools: readonly AgentTool[]
  execShell: ExecShell
  /** Keeps the page's prompt where a `cd` from here left the shell. */
  setCwd: (cwd: string) => void
  /** Open the page's console and run a line there; resolves to what it printed. */
  run: (line: string) => Promise<string>
  setOpen: (open: boolean) => void
}

export interface HyperblissApi {
  run(line: string): Promise<string>
  sh(line: string | TemplateStringsArray, ...values: unknown[]): Promise<string>
  led(message: string): void
  /** Hyperspace, for this many seconds. */
  activate(seconds?: number): string
  dmesg(): BootEvent[]
  open(): void
  close(): void
  help(): void
  readonly products: ContentRow[]
  readonly essays: ContentRow[]
  readonly lab: ContentRow[]
  readonly tools: Record<string, (input?: Record<string, unknown>) => Promise<unknown>>
  readonly commit: string
  readonly source: string
}

interface ContentRow {
  name: string
  version?: string
  date?: string
  url: string
}

export function createDevtoolsApi(deps: DevtoolsDeps): HyperblissApi {
  const rows = (kind: ContentKind): ContentRow[] =>
    deps.manifest.entries
      .filter((entry) => entry.kind === kind)
      .map((entry) => ({
        name: entry.title,
        ...(entry.latestVersion ? { version: entry.latestVersion } : {}),
        ...(kind === 'post' && entry.date ? { date: entry.date } : {}),
        url: new URL(entry.href ?? '/', BASE_URL).href,
      }))

  return {
    activate,
    close: () => deps.setOpen(false),
    commit: COMMIT,
    dmesg: () => bootTimeline(deps.manifest),
    get essays() {
      return rows('post')
    },
    help: greet,
    get lab() {
      return rows('lab')
    },
    led(message) {
      const cell = 9
      for (const line of ledLines(ledText(message))) {
        const { cells, cols } = ledCells(line)
        if (!drawsPictures()) {
          const rows = Array.from({ length: cells.length / cols }, (_, row) =>
            cells.slice(row * cols, (row + 1) * cols).map((c) => (c.lit ? '██' : '  ')),
          )
          console.log(`%c${rows.map((r) => r.join('')).join('\n')}`, `color:${STOPS[1]};line-height:1`)
          continue
        }
        const width = (cols + 2) * cell
        picture(
          width,
          9 * cell,
          `${gradient('w', cols * cell)}<g fill="url(#w)" transform="translate(${cell} ${cell})">${signSvg(line, cell, true)}</g>`,
        )
      }
    },
    open: () => deps.setOpen(true),
    get products() {
      return rows('project')
    },
    run: (line) => Output.from(deps.run(line)),
    sh: (input, ...values) =>
      Output.from(
        deps
          .execShell(shellLine(input, values), { manifest: deps.manifest, setCwd: deps.setCwd })
          .then(({ stdout, stderr }) => [stdout, stderr].filter(Boolean).join('\n')),
      ),
    source: SOURCE_URL,
    tools: Object.fromEntries(
      deps.tools.map((tool) => [
        tool.name,
        (input = {}) => tool.execute(input, { signal: new AbortController().signal }),
      ]),
    ),
  }
}

let greeted = false

/** Put the API on the window, and say hello once per page load. */
export function installDevtools(deps: DevtoolsDeps): void {
  window.hyperbliss = createDevtoolsApi(deps)
  if (greeted) return
  greeted = true
  greet()
}
