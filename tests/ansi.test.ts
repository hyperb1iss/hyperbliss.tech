import { describe, expect, it, vi } from 'vitest'
import { ansiPage, COLUMNS, markdownCard, missingPage } from '@/lib/ansi'
import terminal, { config } from '../netlify/edge-functions/terminal'
import { testBroadcast, testManifest } from './terminal/_harness'

// biome-ignore lint/suspicious/noControlCharactersInRegex: stripping the escapes is the purpose
const bare = (text: string) => text.replace(/\x1b\[[\d;]*m/g, '')
const page = (path: string[], body?: string) =>
  ansiPage(path, { broadcast: testBroadcast, manifest: testManifest }, async () => body)

describe('ansiPage', () => {
  it('fits the home card in 80 columns with the newest things on it', async () => {
    const home = bare((await page([])) ?? '')
    expect(home).toContain('How I AI')
    expect(home).toContain('git-iris v1.0.0')
    expect(home).toContain('/projects/sibyl')
    for (const line of home.split('\n')) expect([...line].length).toBeLessThanOrEqual(COLUMNS)
  })

  it('lists a section, serves a file, and knows when there is nothing', async () => {
    expect(bare((await page(['lab'])) ?? '')).toContain('Regex Nightmares')
    expect(bare((await page(['projects', 'sibyl'], '---\ntitle: x\n---\n\nbody text')) ?? '')).toBe(
      '\nSibyl\n\nbody text\n\n',
    )
    const read = vi.fn()
    expect(await ansiPage(['etc', 'passwd'], { broadcast: testBroadcast, manifest: testManifest }, read)).toBeNull()
    expect(read).not.toHaveBeenCalled()
    for (const inherited of ['constructor', 'toString', '__proto__']) expect(await page([inherited])).toBeNull()
  })

  it('never sends a control character back from the request', () => {
    expect(missingPage(['blog', '\x1b]0;pwned\x07', '\x9b2J'])).toBe('nothing at /blog/]0;pwned/2J\n')
  })
})

describe('markdownCard', () => {
  it('folds prose under itself and leaves code alone', () => {
    const code = `const x = '${'y'.repeat(100)}'`
    const lines = bare(markdownCard(`# T\n\n- ${'word '.repeat(40)}\n\n\`\`\`ts\n${code}\n\`\`\``, 'unused')).split(
      '\n',
    )
    expect(lines).toContain(code)
    expect(lines[3]).toMatch(/^• word/)
    expect(lines[4]).toMatch(/^ {2}word/)
    for (const line of lines.filter((candidate) => candidate !== code)) expect(line.length).toBeLessThanOrEqual(80)
  })

  it('drops escape bytes a file might carry', () => {
    expect(bare(markdownCard('# T\n\nred \x1b]0;title\x07alert', ''))).toContain('red ]0;titlealert')
  })
})

describe('the curl door', () => {
  const ask = (path: string, accept = '*/*') =>
    terminal(new Request(`https://hyperbliss.tech${path}`, { headers: { accept } }))?.pathname

  it('sends terminals to the page made for them, and html to whoever names it', () => {
    expect(ask('/')).toBe('/api/ansi/')
    expect(ask('/blog/how-i-ai/')).toBe('/api/ansi/blog/how-i-ai/')
    expect(ask('/', 'text/html')).toBeUndefined()
    // An old address goes on to its redirect instead of a 404.
    expect(ask('/blog/2026.03.01_terminal-renaissance')).toBeUndefined()
  })

  it('never matches a browser or a crawler', () => {
    const match = new RegExp(config.header['user-agent'])
    for (const agent of ['curl/8.14.1', 'HTTPie/3.2.4', 'xh/0.24.0']) expect(match.test(agent)).toBe(true)
    for (const agent of [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'facebookexternalhit/1.1',
    ])
      expect(match.test(agent)).toBe(false)
  })
})
