'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Broadcast, Manifest } from '@/lib/terminal/types'
import { trace } from '@/lib/trace'
import { styled } from '../../../styled-system/jsx'
import { categoryOf } from './analytics'
import { complete, fsPaths } from './complete'
import { createContext } from './context'
import { execute, type ShellRunner } from './executor'
import { History, loadHistory } from './history'
import PromptLabel from './PromptLabel'
import { registry as sharedRegistry } from './registry'
import { OutputText } from './render'
import StatusBoard from './StatusBoard'
import { appendEntry, createScrollback, type Scrollback } from './session'
import { applyTerminalTheme } from './theme'
import type { CommandRegistry, OutputStream } from './types'
import type { AgentTool } from './webmcp'

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Styles
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const Shell = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  font-family: var(--font-mono);
  font-size: 1.4rem;
  line-height: 1.6;
  color: var(--term-ink);
  background: var(--term-bg);
  border: 1px solid rgba(244, 240, 255, 0.16);
  border-radius: 1.4rem;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
  overflow: hidden;
  cursor: text;
  transition: border-color var(--duration-normal) var(--ease-silk);

  /* One crisp line of the brand gradient across the top edge. */
  &::before {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    height: 3px;
    background: linear-gradient(90deg, var(--led-1), var(--led-2) 45%, var(--led-3));
  }

  &:focus-within {
    border-color: rgba(128, 255, 234, 0.4);
  }

  @media (max-width: 768px) {
    font-size: 1.3rem;
  }
`

const TitleBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.6rem;
  padding: 1.5rem 2rem 1.1rem;
  border-bottom: 1px solid rgba(244, 240, 255, 0.08);
  user-select: none;
  flex-shrink: 0;
`

const TitleText = styled.span`
  font-size: 1.2rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--term-dim);
`

const Keys = styled.span`
  display: flex;
  align-items: center;
  gap: 0.8rem;
  font-size: 1.2rem;
  color: var(--term-faint);

  & kbd {
    font-family: inherit;
    font-size: 1.1rem;
    padding: 0.1rem 0.6rem;
    border: 1px solid rgba(244, 240, 255, 0.2);
    border-radius: 0.4rem;
    color: var(--term-soft);
  }
  & kbd:not(:first-child) {
    margin-left: 0.8rem;
  }

  @media (max-width: 640px) {
    display: none;
  }
`

const OutputLog = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 1.6rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 2px;
  scrollbar-width: thin;
  scrollbar-color: rgba(244, 240, 255, 0.22) transparent;

  &::-webkit-scrollbar { width: 8px; }
  &::-webkit-scrollbar-thumb {
    background: rgba(244, 240, 255, 0.22);
    border-radius: var(--radius-full);
  }
`

const Row = styled.div`
  display: block;
  white-space: pre-wrap;
  word-break: break-word;
`

const InputForm = styled.form`
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  padding: 1.2rem 2rem 1.6rem;
  border-top: 1px solid rgba(244, 240, 255, 0.08);
  flex-shrink: 0;
`

const Footer = styled.div`
  flex-shrink: 0;
  border-top: 1px solid rgba(244, 240, 255, 0.08);
`

const InputCaret = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
`

const StyledInput = styled.input`
  width: 100%;
  background: transparent;
  border: none;
  outline: none;
  font-family: var(--font-mono);
  font-size: inherit;
  color: #ffffff;
  caret-color: var(--term-accent);
  padding: 0;

  &::placeholder {
    color: var(--text-muted);
    opacity: 0.7;
  }
`

const VisuallyHidden = styled.label`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
`

const Hint = styled.span`
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  /* One line always: wrapped, it would spill over the keys below. */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  color: var(--text-muted);

  & .blink {
    animation: silkTerminalCaretBlink 1.1s step-end infinite;
    color: var(--term-accent);
  }

  @media (prefers-reduced-motion: reduce) {
    & .blink { animation: none; }
  }
`

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Terminal
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface TerminalHandle {
  /** Run a line as if it were typed; resolves to the text it printed. */
  run(line: string): Promise<string>
  focus(): void
  print(node: React.ReactNode, stream?: OutputStream): void
  cwd(): string
  setCwd(cwd: string): void
}

export interface TerminalProps {
  manifest: Manifest
  broadcast: Broadcast
  registry?: CommandRegistry
  shellRunner?: ShellRunner
  /** Don't steal focus on mount (mobile: avoid popping the soft keyboard). */
  autoFocusInput?: boolean
  /** Fired with a coarse command category for analytics (never raw input). */
  onCommandCategory?: (category: string) => void
  /** Client-side deep-link navigation; defaults to a full navigation. */
  onNavigate?: (href: string) => void
  /**
   * What the console opens with: the commands of a shared-session URL, or an
   * empty list for the welcome. Undefined prints nothing, so a caller can hold
   * the console until it has read the URL.
   */
  replayCommands?: string[]
  /** What earlier openings of the console printed. Without one the terminal starts blank. */
  scrollback?: Scrollback
  /** The tools browser agents get, for the `mcp` command. */
  tools?: readonly AgentTool[]
  /** Imperative handle (chips, the palette, and the session drive the terminal through this). */
  handleRef?: { current: TerminalHandle | null }
  /** Rendered inside the frame under the prompt (the quick command keys). */
  footer?: React.ReactNode
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export default function Terminal({
  manifest,
  broadcast,
  registry = sharedRegistry,
  shellRunner,
  autoFocusInput = false,
  onCommandCategory,
  onNavigate,
  replayCommands,
  scrollback,
  tools,
  handleRef,
  footer,
}: TerminalProps) {
  const [ownScrollback] = useState(createScrollback)
  const kept = scrollback ?? ownScrollback
  const [log, setLog] = useState(kept.log)
  const [input, setInput] = useState('')
  const [focused, setFocused] = useState(false)
  const [cwd, setCwd] = useState(kept.cwd)

  const inputRef = useRef<HTMLInputElement>(null)
  const logRef = useRef<HTMLDivElement>(null)
  // The shell owns authoritative cwd via session env; this mirror drives the
  // prompt display and is kept in sync through ctx.setCwd.
  const cwdRef = useRef(kept.cwd)
  cwdRef.current = cwd
  const historyRef = useRef<History>(new History())
  /** Runs a line and resolves to the ids of the rows it printed. */
  const runRef = useRef<(line: string) => Promise<number[]>>(async () => [])
  const activeControllersRef = useRef<Set<AbortController>>(new Set())

  const paths = useMemo(() => fsPaths(manifest), [manifest])

  // Load persisted history on mount (client-only — no hydration mismatch).
  useEffect(() => {
    historyRef.current = new History(loadHistory(), { persist: true })
  }, [])

  // Hand back what the next opening of the console should start from.
  useEffect(() => {
    kept.log = log
    kept.cwd = cwd
  }, [kept, log, cwd])

  const pushEntry = useCallback(
    (node: React.ReactNode, stream: OutputStream = 'stdout') => {
      // Capture the id NOW, not inside the updater: batched updaters run later
      // and would all read the final id, colliding keys.
      kept.lastId += 1
      const id = kept.lastId
      setLog((prev) => appendEntry(prev, { id, node, stream }))
      return id
    },
    [kept],
  )

  const clear = useCallback(() => {
    setLog([])
  }, [])

  // Stable entry point used by ctx.run, chips, and the imperative handle.
  const run = useCallback((line: string) => runRef.current(line), [])

  const abortActiveCommands = useCallback(() => {
    for (const controller of activeControllersRef.current) {
      controller.abort()
    }
    activeControllersRef.current.clear()
  }, [])

  const handleRun = useCallback(
    async (raw: string) => {
      if (raw.trim().length === 0) {
        pushEntry(<PromptLabel cwd={cwdRef.current} />, 'input')
        return []
      }
      pushEntry(
        <Row>
          <PromptLabel cwd={cwdRef.current} />
          <OutputText stream="input">{raw}</OutputText>
        </Row>,
        'input',
      )
      historyRef.current.add(raw)
      onCommandCategory?.(categoryOf(raw, registry))
      const controller = new AbortController()
      activeControllersRef.current.add(controller)

      const printed: number[] = []
      const ctx = createContext({
        broadcast,
        clear,
        cwd: cwdRef.current,
        history: historyRef.current.entries,
        manifest,
        navigate: (href) => {
          if (onNavigate) onNavigate(href)
          else if (typeof window !== 'undefined') window.location.assign(href)
        },
        print: (node, stream) => {
          printed.push(pushEntry(node, stream))
        },
        registry,
        run: async (line) => {
          printed.push(...(await run(line)))
        },
        setCwd,
        setTheme: applyTerminalTheme,
        signal: controller.signal,
        tools,
      })
      const start = performance.now()
      try {
        await execute(raw, ctx, shellRunner)
      } catch (error) {
        if (!isAbortError(error)) throw error
      } finally {
        trace('shell', raw, start)
        activeControllersRef.current.delete(controller)
      }
      return printed
    },
    [broadcast, clear, manifest, onCommandCategory, onNavigate, pushEntry, registry, run, shellRunner, tools],
  )

  useEffect(() => {
    runRef.current = handleRun
  }, [handleRun])

  useEffect(() => {
    return () => {
      abortActiveCommands()
    }
  }, [abortActiveCommands])

  // Follow the newest output. When one command prints more than the log can
  // show, hold its own prompt line at the top instead, so long output (help)
  // reads from its first line. `log` is the re-run trigger.
  // biome-ignore lint/correctness/useExhaustiveDependencies: log drives the re-run, ref is read in-body
  useEffect(() => {
    const el = logRef.current
    if (!el) return
    const prompts = el.querySelectorAll<HTMLElement>('[data-stream="input"]')
    const last = prompts[prompts.length - 1]
    const top = last ? last.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop : 0
    const padding = Number.parseFloat(getComputedStyle(el).paddingTop) || 0
    el.scrollTop = last && el.scrollHeight - top > el.clientHeight ? top - padding : el.scrollHeight
  }, [log])

  useEffect(() => {
    if (autoFocusInput) inputRef.current?.focus()
  }, [autoFocusInput])

  // Reading the rows back gives whoever asked exactly what the visitor sees,
  // whether a command printed text or drew something. Only its own rows, because
  // the visitor or another caller may be running something at the same time.
  const runAndRead = useCallback(
    async (line: string) => {
      const printed = await run(line)
      const row = (id: number) => logRef.current?.querySelector<HTMLElement>(`[data-entry="${id}"]`)
      // Printing only queues the rows, so wait for React to put the last one in
      // the log. It may never come, if the console closed or the log was cleared.
      const last = printed.at(-1)
      for (let tries = 0; last !== undefined && !row(last) && tries < 20; tries++)
        await new Promise((resolve) => setTimeout(resolve, 10))
      return printed
        .map((id) => row(id))
        .map((el) => (el?.innerText ?? el?.textContent ?? '').trimEnd())
        .filter(Boolean)
        .join('\n')
    },
    [run],
  )

  useEffect(() => {
    if (handleRef) {
      handleRef.current = {
        cwd: () => cwdRef.current,
        focus: () => inputRef.current?.focus(),
        print: pushEntry,
        run: runAndRead,
        setCwd,
      }
      return () => {
        handleRef.current = null
      }
    }
  }, [handleRef, pushEntry, runAndRead])

  // Open on the welcome, or replay a shared session. Once: reopening the
  // console picks up where it was left.
  useEffect(() => {
    if (!replayCommands || kept.greeted) return
    let cancelled = false
    const open = async () => {
      // Yield once before the first paint so React strict-mode's double effect-
      // invoke (dev) cancels the first run before it prints anything.
      await Promise.resolve()
      if (cancelled) return
      kept.greeted = true
      if (replayCommands.length === 0) {
        // An agent may have printed before the console was ever opened, and the
        // welcome still belongs at the top.
        kept.lastId += 1
        const id = kept.lastId
        setLog((prev) => [{ id, node: <StatusBoard />, stream: 'stdout' }, ...prev])
        return
      }
      for (const cmd of replayCommands) {
        if (cancelled) return
        await run(cmd)
      }
    }
    void open()
    return () => {
      cancelled = true
    }
  }, [kept, run, replayCommands])

  const submit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      const line = input
      setInput('')
      void run(line)
    },
    [input, run],
  )

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      // ↑/↓ are intercepted ONLY here, on the focused input — the page scrolls
      // normally everywhere else (Q6, no scroll trap).
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        const prev = historyRef.current.prev(input)
        if (prev !== null) setInput(prev)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        const next = historyRef.current.next()
        if (next !== null) setInput(next)
      } else if (e.key === 'Tab') {
        e.preventDefault()
        const result = complete(input, { commands: registry.names(), paths })
        if (result.matches.length === 1) {
          setInput(result.completedLine)
        } else if (result.matches.length > 1) {
          setInput(result.completedLine)
          pushEntry(<OutputText stream="system">{result.matches.join('   ')}</OutputText>)
        }
      } else if (e.key === 'l' && e.ctrlKey) {
        e.preventDefault()
        clear()
      } else if (e.key === 'c' && e.ctrlKey) {
        e.preventDefault()
        abortActiveCommands()
        pushEntry(
          <Row>
            <PromptLabel cwd={cwdRef.current} />
            <OutputText stream="input">{`${input}^C`}</OutputText>
          </Row>,
          'input',
        )
        setInput('')
        historyRef.current.reset()
      }
    },
    [abortActiveCommands, clear, input, paths, pushEntry, registry],
  )

  const focusInput = useCallback(() => {
    // Don't steal focus mid text-selection.
    if (typeof window !== 'undefined' && window.getSelection()?.toString()) return
    inputRef.current?.focus()
  }, [])

  return (
    <Shell onMouseUp={focusInput}>
      <TitleBar>
        <TitleText>Hyperbliss console</TitleText>
        <Keys aria-hidden="true">
          <kbd>`</kbd> open <kbd>⌘K</kbd> commands <kbd>esc</kbd> close
        </Keys>
      </TitleBar>

      <OutputLog aria-label="Terminal output" aria-live="polite" ref={logRef} role="log" tabIndex={0}>
        {log.map((e) => (
          <Row data-entry={e.id} data-stream={e.stream} key={e.id}>
            {e.node}
          </Row>
        ))}
      </OutputLog>

      <InputForm onSubmit={submit}>
        <PromptLabel cwd={cwd} />
        <VisuallyHidden htmlFor="terminal-input">Terminal input: type a command and press Enter</VisuallyHidden>
        <InputCaret>
          <StyledInput
            aria-describedby="terminal-hint"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="go"
            id="terminal-input"
            onBlur={() => setFocused(false)}
            onChange={(e) => setInput(e.target.value)}
            onFocus={() => setFocused(true)}
            onKeyDown={onKeyDown}
            ref={inputRef}
            spellCheck={false}
            type="text"
            value={input}
          />
          {input.length === 0 && (
            <Hint aria-hidden={focused} id="terminal-hint">
              {focused ? <span className="blink">▍</span> : <>try &apos;help&apos; or tap a command</>}
            </Hint>
          )}
        </InputCaret>
      </InputForm>
      {footer && <Footer>{footer}</Footer>}
    </Shell>
  )
}
