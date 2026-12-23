// One console session per tab. The panel unmounts whenever the console closes,
// so what has to outlive it sits here: the scrollback, the working directory,
// and the shell with its exports. Anything that is not the prompt (a browser
// agent, the devtools API) prints through the session too, which reaches the
// screen when the console is open and waits in the scrollback when it is not.

import type { ReactNode } from 'react'
import PromptLabel from './PromptLabel'
import { OutputText } from './render'
import type { ShellSession } from './shell'
import type { TerminalHandle } from './Terminal'
import type { LogEntry, OutputStream } from './types'

/** Older output is dropped past this, so a long-lived tab stays light. */
const MAX_ENTRIES = 500
const READY_TIMEOUT_MS = 8000
const READY_POLL_MS = 40

export interface Scrollback {
  log: LogEntry[]
  cwd: string
  lastId: number
  /** The welcome (or a shared session) has been printed once already. */
  greeted: boolean
}

export const createScrollback = (): Scrollback => ({ cwd: '/', greeted: false, lastId: 0, log: [] })

export const appendEntry = (log: readonly LogEntry[], entry: LogEntry): LogEntry[] =>
  [...log, entry].slice(-MAX_ENTRIES)

export interface ConsoleSession {
  readonly shell: ShellSession
  readonly scrollback: Scrollback
  /** The mounted terminal, or null while the console is closed. */
  readonly handle: { current: TerminalHandle | null }
  print(node: ReactNode, stream?: OutputStream): void
  /** Echo a line at the agent's own prompt. */
  echoAgent(line: string): void
  setCwd(cwd: string): void
  /** The terminal, once an opening console has mounted it. */
  ready(): Promise<TerminalHandle>
}

export function createConsoleSession(shell: ShellSession): ConsoleSession {
  const scrollback = createScrollback()
  const handle: ConsoleSession['handle'] = { current: null }

  const print: ConsoleSession['print'] = (node, stream = 'stdout') => {
    if (handle.current) {
      handle.current.print(node, stream)
      return
    }
    scrollback.lastId += 1
    scrollback.log = appendEntry(scrollback.log, { id: scrollback.lastId, node, stream })
  }

  return {
    echoAgent(line) {
      print(
        <>
          <PromptLabel cwd={handle.current?.cwd() ?? scrollback.cwd} user="agent" />
          <OutputText stream="input">{line}</OutputText>
        </>,
        'input',
      )
    },
    handle,
    print,
    async ready() {
      const deadline = performance.now() + READY_TIMEOUT_MS
      while (!handle.current) {
        if (performance.now() > deadline) throw new Error('the console did not open')
        await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS))
      }
      return handle.current
    },
    scrollback,
    setCwd(cwd) {
      if (handle.current) handle.current.setCwd(cwd)
      else scrollback.cwd = cwd
    },
    shell,
  }
}
