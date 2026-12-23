'use client'

// The hero: the interactive terminal as the entire first viewport. The Terminal
// is loaded client-only (ssr:false) over a deterministic skeleton so there's no
// hydration flash and no server/client markup mismatch. The command keys in its
// footer are the primary mobile navigation and drive it through its handle.

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { trackTerminalCommand } from '@/lib/analytics'
import type { Broadcast, Manifest } from '@/lib/terminal/types'
import { styled } from '../../../styled-system/jsx'
import CommandChips from './CommandChips'
import CommandPalette from './CommandPalette'
import './commands'
import { registry } from './registry'
import type { ConsoleSession } from './session'
import { decodeSession } from './share'
import type { AgentTool } from './webmcp'

const HeroWrap = styled.section`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: var(--space-8) var(--space-4) var(--space-6);

  @media (max-width: 768px) {
    padding: var(--space-4) var(--space-3) var(--space-4);
  }
`

const Frame = styled.div`
  width: 100%;
  height: clamp(420px, 70vh, 720px);
  min-height: 0;

  @media (max-width: 768px) {
    height: clamp(380px, 64vh, 560px);
  }
`

// Static pre-hydration placeholder; mirrors the terminal frame to avoid layout
// shift. No animation.
const Skeleton = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  font-family: var(--font-mono);
  font-size: 1.4rem;
  background: var(--term-bg);
  border: 1px solid rgba(244, 240, 255, 0.16);
  border-radius: 1.4rem;
  overflow: hidden;

  & .body {
    flex: 1;
    padding: 5.6rem 2rem 2rem;
    color: var(--term-faint);
  }
`

function TerminalSkeleton() {
  return (
    <Skeleton aria-hidden="true">
      <div className="body">guest@hyperbliss:/$ starting…</div>
    </Skeleton>
  )
}

const Terminal = dynamic(() => import('./Terminal'), {
  loading: () => <TerminalSkeleton />,
  ssr: false,
})

export interface TerminalHeroProps {
  manifest: Manifest
  broadcast: Broadcast
  /** The tab's console session: scrollback, shell, and the way back to this terminal. */
  session: ConsoleSession
  tools: readonly AgentTool[]
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export default function TerminalHero({ manifest, broadcast, session, tools }: TerminalHeroProps) {
  const router = useRouter()
  const { handle } = session
  const [autoFocus, setAutoFocus] = useState(false)

  // Undefined until the URL is read, so the console never prints its welcome
  // ahead of a shared session.
  const [replay, setReplay] = useState<string[]>()
  useEffect(() => {
    // A hash that names an element on the page is an anchor link, not a session.
    const hash = window.location.hash
    const isAnchor = hash.length > 1 && document.getElementById(safeDecode(hash.slice(1))) !== null
    setReplay(isAnchor ? [] : decodeSession(hash))
  }, [])

  // Auto-focus only on true mouse devices so we never pop the soft keyboard on
  // touch — chips are the touch entry point. `hover: hover` + `pointer: fine`
  // is the canonical "has a mouse" query and avoids mobile false-positives.
  useEffect(() => {
    setAutoFocus(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false)
  }, [])

  const [paletteOpen, setPaletteOpen] = useState(false)

  const runChip = useCallback(
    (command: string) => {
      handle.current?.run(command)
      handle.current?.focus()
    },
    [handle],
  )

  const onNavigate = useCallback((href: string) => router.push(href), [router])

  // ⌘K / Ctrl+K toggles the command palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <HeroWrap aria-label="Interactive terminal: explore hyperbliss.tech">
      <Frame>
        <Terminal
          autoFocusInput={autoFocus}
          broadcast={broadcast}
          footer={<CommandChips onCategory={trackTerminalCommand} onRun={runChip} />}
          handleRef={handle}
          manifest={manifest}
          onCommandCategory={trackTerminalCommand}
          onNavigate={onNavigate}
          replayCommands={replay}
          scrollback={session.scrollback}
          shellRunner={session.shell.runShell}
          tools={tools}
        />
      </Frame>
      <CommandPalette
        onClose={() => {
          setPaletteOpen(false)
          // Back to the prompt, so typing continues where it left off.
          handle.current?.focus()
        }}
        onRun={(command) => {
          trackTerminalCommand(`palette:${command}`)
          handle.current?.run(command)
        }}
        open={paletteOpen}
        registry={registry}
      />
    </HeroWrap>
  )
}
