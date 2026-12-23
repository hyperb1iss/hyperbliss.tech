import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HeaderProvider } from '@/components/HeaderContext'
import TerminalConsole from '@/components/terminal/TerminalConsole'
import { FakeModelContext, installModelContext, testBroadcast, testManifest } from './_harness'

const push = vi.fn()
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ push }) }))
vi.mock('@/lib/analytics', () => ({ trackTerminalCommand: vi.fn() }))

const mount = () =>
  render(
    <StrictMode>
      <HeaderProvider>
        <TerminalConsole broadcast={testBroadcast} manifest={testManifest} />
        <input aria-label="elsewhere" />
      </HeaderProvider>
    </StrictMode>,
  )

const handle = () => screen.getByRole('button', { name: /terminal console/i })

describe('TerminalConsole', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_TERMINAL_HERO', 'true')
    vi.stubEnv('NEXT_PUBLIC_WEBMCP', 'true')
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    cleanup()
    installModelContext(undefined)
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    delete window.hyperbliss
  })

  it('offers its tools while the console is still closed, and withdraws them on unmount', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const modelContext = new FakeModelContext()
    installModelContext(modelContext)

    const page = mount()
    await waitFor(() => expect(modelContext.registered.size).toBe(8))
    expect(handle()).toHaveAttribute('aria-expanded', 'false')
    expect(warn).not.toHaveBeenCalled()

    page.unmount()
    expect(modelContext.registered.size).toBe(0)
  })

  it('shows what an agent does on the handle', async () => {
    const modelContext = new FakeModelContext()
    installModelContext(modelContext)
    mount()
    await waitFor(() => expect(modelContext.registered.size).toBe(8))

    await act(async () => {
      await modelContext.executeTool({ description: '', name: 'navigate' }, { href: '/projects/sibyl' })
    })
    expect(push).toHaveBeenCalledWith('/projects/sibyl/')
    expect(handle()).toHaveTextContent('agent@hyperbliss:~$ navigate')
  })

  it('opens on the backtick, except where a backtick is being typed', async () => {
    mount()
    fireEvent.keyDown(screen.getByLabelText('elsewhere'), { key: '`' })
    expect(handle()).toHaveAttribute('aria-expanded', 'false')
    fireEvent.keyDown(document.body, { key: '`', metaKey: true })
    expect(handle()).toHaveAttribute('aria-expanded', 'false')

    fireEvent.keyDown(document.body, { key: '`' })
    expect(handle()).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(handle()).toHaveAttribute('aria-expanded', 'false')
  })

  it('puts the same tools on window.hyperbliss, WebMCP or not', async () => {
    mount()
    await waitFor(() => expect(window.hyperbliss).toBeDefined(), { timeout: 5000 })
    await expect(window.hyperbliss?.tools.list_content({ kind: 'lab' })).resolves.toMatchObject({
      entries: [expect.objectContaining({ title: 'Regex Nightmares' })],
    })
  })
})
