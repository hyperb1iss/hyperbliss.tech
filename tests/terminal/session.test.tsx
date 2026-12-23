import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Registry } from '@/components/terminal/registry'
import { appendEntry, createConsoleSession } from '@/components/terminal/session'
import type { ShellSession } from '@/components/terminal/shell'
import Terminal from '@/components/terminal/Terminal'
import { testBroadcast, testManifest } from './_harness'

const session = () => createConsoleSession({ execShell: vi.fn() } as unknown as ShellSession)

afterEach(cleanup)

describe('console session', () => {
  it('keeps the log across a close, along with what happened in between', async () => {
    const s = session()
    const registry = new Registry()
    registry.register({ name: 'hello', run: () => 'hi there', summary: 'greet' })
    const open = () =>
      render(
        <Terminal
          broadcast={testBroadcast}
          handleRef={s.handle}
          manifest={testManifest}
          registry={registry}
          scrollback={s.scrollback}
        />,
      )

    const first = open()
    await userEvent.type(screen.getByLabelText(/terminal input/i), 'hello{Enter}')
    await waitFor(() => expect(screen.getByText('hi there')).toBeInTheDocument())
    expect(s.handle.current).not.toBeNull()
    first.unmount()
    expect(s.handle.current).toBeNull()

    s.echoAgent('search_content rust')
    open()
    expect(screen.getAllByText('hi there')).toHaveLength(1)
    expect(screen.getByText('search_content rust')).toBeInTheDocument()
  })

  it('drops the oldest output past the cap', () => {
    let log = appendEntry([], { id: 0, node: null, stream: 'stdout' })
    for (let id = 1; id < 620; id++) log = appendEntry(log, { id, node: null, stream: 'stdout' })
    expect(log).toHaveLength(500)
    expect(log.at(-1)?.id).toBe(619)
  })
})
