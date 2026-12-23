import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDevtoolsApi, cubeSvg, shellLine } from '@/components/terminal/devtools'
import { testManifest } from './_harness'

const api = (execShell = vi.fn(async () => ({ exitCode: 0, stderr: '', stdout: 'out' }))) => ({
  execShell,
  hb: createDevtoolsApi({
    execShell,
    manifest: testManifest,
    run: async (line) => `ran ${line}`,
    setCwd,
    setOpen: vi.fn(),
    tools: [],
  }),
})

const setCwd = vi.fn()
const line = (input: TemplateStringsArray, ...values: unknown[]) => shellLine(input, values)
const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

afterEach(() => vi.restoreAllMocks())

describe('shellLine', () => {
  it('leaves the typed part alone and makes each value one quoted word', () => {
    const file = "it's; rm -rf /"
    expect(line`cat ${file} | head -${3}`).toBe(`cat 'it'\\''s; rm -rf /' | head -'3'`)
    expect(line`grep "a\\b" /blog`).toBe('grep "a\\\\b" /blog')
    expect(shellLine('ls | wc -l', [])).toBe('ls | wc -l')
  })
})

describe('window.hyperbliss', () => {
  it('prints a bare call, and stays quiet when the caller takes the text', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const { hb } = api()

    expect(await hb.run('help')).toBe('ran help')
    await settle()
    expect(log).not.toHaveBeenCalled()

    void hb.sh`ls`
    await settle()
    expect(log).toHaveBeenCalledExactlyOnceWith('out')
  })

  it('reports a failed bare call instead of leaving an unhandled rejection', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { hb } = api(vi.fn(async () => Promise.reject(new Error('no shell'))))
    void hb.sh`ls`
    await settle()
    expect(error).toHaveBeenCalledExactlyOnceWith('no shell')
    await expect(hb.sh`ls`).rejects.toThrow('no shell')
  })

  it('gives a cd the page prompt to move', async () => {
    const { execShell, hb } = api()
    await hb.sh('cd /projects')
    expect(execShell).toHaveBeenCalledWith('cd /projects', { manifest: testManifest, setCwd })
  })

  it('draws a sign as text where the console cannot show pictures', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    api().hb.led('hi')
    expect(log.mock.calls[0][0].split('\n')).toHaveLength(7)
    expect(log.mock.calls[0][0]).toContain('██')
  })

  it('lists content as rows for console.table', () => {
    expect(api().hb.essays).toEqual([
      { date: '2026-01-01', name: 'How I AI', url: 'https://hyperbliss.tech/blog/how-i-ai/' },
    ])
  })
})

describe('cubeSvg', () => {
  it('draws 32 edges, animated only when motion is welcome', () => {
    expect(cubeSvg(100, true).match(/<path /g)).toHaveLength(32)
    expect(cubeSvg(100, true)).not.toContain('<animate')
    expect(cubeSvg(100, false)).toContain('repeatCount="indefinite"')
  })
})
