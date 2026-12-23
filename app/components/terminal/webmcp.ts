// The tools a browser agent gets on this site (WebMCP). The list is built apart
// from its registration, because agents are only one way in: the console's
// `mcp` command and `hyperbliss.tools` in the devtools call the same functions,
// in browsers that have never heard of WebMCP.

import type { ReactNode } from 'react'
import { NAV_ITEMS } from '@/lib/navigation'
import {
  type Broadcast,
  type ContentKind,
  type Manifest,
  type ManifestEntry,
  PUBLIC_CONTENT_KINDS,
} from '@/lib/terminal/types'
import { trace } from '@/lib/trace'
import type { FsBodies } from './fsClient'
import { ledText } from './led'
import { bootTimeline } from './machine'
import { text } from './render'
import type { ExecShell } from './shell'
import { TERMINAL_THEMES, type TerminalTheme } from './theme'
import type { OutputStream } from './types'

const READ_BODY_LIMIT = 8000
const MAX_QUERY_LENGTH = 120
const MAX_PATH_LENGTH = 256
const MAX_HREF_LENGTH = 256
const MAX_SIGN_LENGTH = 48
const MAX_SHELL_LINE_LENGTH = 300
const MAX_SHELL_OUTPUT_LENGTH = 12000
const SHELL_TIMEOUT_MS = 8000
const SEARCHABLE_KINDS = new Set<ContentKind>(PUBLIC_CONTENT_KINDS)
const LISTABLE_KINDS = new Set<ContentKind>(['project', 'post', 'lab'])

type PublicEntry = Pick<
  ManifestEntry,
  'date' | 'emoji' | 'href' | 'kind' | 'latestVersion' | 'path' | 'status' | 'summary' | 'tags' | 'title'
>

type ToolResult = Record<string, unknown>
type PublicEnv = Record<string, string | undefined>

export type AgentTool = ModelContextTool

export interface AgentToolDeps {
  manifest: Manifest
  broadcast: Broadcast
  fetchBodies: (paths?: readonly string[]) => Promise<FsBodies>
  navigate: (href: string) => void
  setTheme: (name: TerminalTheme) => void
  /** Open the console and light a sign on its LED wall. */
  lightSign: (message: string, scroll: boolean) => Promise<void>
  execShell: ExecShell
  /** Print to the console's log, whether or not it is open. */
  print: (node: ReactNode, stream?: OutputStream) => void
  setCwd: (cwd: string) => void
}

export function isWebMcpEnabled(env?: PublicEnv): boolean {
  return (
    (env?.NEXT_PUBLIC_TERMINAL_HERO ?? process.env.NEXT_PUBLIC_TERMINAL_HERO) === 'true' &&
    (env?.NEXT_PUBLIC_WEBMCP ?? process.env.NEXT_PUBLIC_WEBMCP) === 'true'
  )
}

export function isWebMcpShellEnabled(env?: PublicEnv): boolean {
  return isWebMcpEnabled(env) && (env?.NEXT_PUBLIC_WEBMCP_SHELL ?? process.env.NEXT_PUBLIC_WEBMCP_SHELL) === 'true'
}

export function getModelContext(): ModelContext | null {
  return (typeof document !== 'undefined' && document.modelContext) || null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function inputString(input: unknown, key: string, maxLength: number): string | null {
  if (!isRecord(input)) return null
  const value = input[key]
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > maxLength) return null
  return trimmed
}

function inputOptionalKind(input: unknown): ContentKind | null | undefined {
  if (!isRecord(input) || input.kind === undefined) return undefined
  if (typeof input.kind !== 'string') return null
  return SEARCHABLE_KINDS.has(input.kind as ContentKind) ? (input.kind as ContentKind) : null
}

function publicEntry(entry: ManifestEntry): PublicEntry {
  return {
    date: entry.date,
    emoji: entry.emoji,
    href: entry.href,
    kind: entry.kind,
    latestVersion: entry.latestVersion,
    path: entry.path,
    status: entry.status,
    summary: entry.summary,
    tags: entry.tags,
    title: entry.title,
  }
}

function publicEntries(manifest: Manifest): PublicEntry[] {
  return manifest.entries.filter((entry) => SEARCHABLE_KINDS.has(entry.kind)).map(publicEntry)
}

function error(message: string): ToolResult {
  return { error: message }
}

function capText(value: string, limit: number): { text: string; truncated: boolean } {
  if (value.length <= limit) return { text: value, truncated: false }
  return { text: value.slice(0, Math.max(0, limit)), truncated: true }
}

function capShellOutput(result: Awaited<ReturnType<ExecShell>>): ToolResult {
  const stdout = capText(result.stdout, MAX_SHELL_OUTPUT_LENGTH)
  const stderrLimit = Math.max(0, MAX_SHELL_OUTPUT_LENGTH - stdout.text.length)
  const stderr = capText(result.stderr, stderrLimit)
  return {
    exitCode: result.exitCode,
    stderr: stderr.text,
    stdout: stdout.text,
    truncated: stdout.truncated || stderr.truncated,
  }
}

function isAbortError(value: unknown): boolean {
  return value instanceof DOMException
    ? value.name === 'AbortError'
    : value instanceof Error && value.name === 'AbortError'
}

function isShellUnavailable(value: unknown): boolean {
  return value instanceof Error && value.name === 'ShellUnavailableError'
}

function isShellTimeout(value: unknown): boolean {
  return value instanceof Error && value.name === 'ShellTimeoutError'
}

function manifestPathSet(manifest: Manifest): Set<string> {
  return new Set(manifest.entries.filter((entry) => SEARCHABLE_KINDS.has(entry.kind)).map((entry) => entry.path))
}

function allowedHrefSet(manifest: Manifest): Set<string> {
  const routeHrefs = NAV_ITEMS.map((item) => `${item.href}/`)
  return new Set(['/', ...routeHrefs, ...manifest.entries.flatMap((entry) => (entry.href ? [entry.href] : []))])
}

function hasControlChars(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code < 32 || code === 127) return true
  }
  return false
}

function normalizeHref(input: unknown, manifest: Manifest): string | null {
  const href = inputString(input, 'href', MAX_HREF_LENGTH)
  if (!href) return null
  if (!href.startsWith('/') || href.startsWith('//') || href.includes('#') || href.includes('?')) return null
  if (hasControlChars(href)) return null
  const normalized = href === '/' ? '/' : `${href.replace(/\/+$/, '')}/`
  return allowedHrefSet(manifest).has(normalized) ? normalized : null
}

function filterEntries(manifest: Manifest, kind: ContentKind): PublicEntry[] {
  if (!LISTABLE_KINDS.has(kind)) return []
  return manifest.entries.filter((entry) => entry.kind === kind).map(publicEntry)
}

function searchEntries(manifest: Manifest, query: string, kind?: ContentKind): PublicEntry[] {
  const needle = query.toLowerCase()
  return publicEntries(manifest).filter((entry) => {
    if (kind && entry.kind !== kind) return false
    const haystack = [entry.title, entry.summary, entry.path, entry.tags.join(' ')].join(' ').toLowerCase()
    return haystack.includes(needle)
  })
}

// JSON Schema for what the read tools return, so an agent can chain them (a
// path from search_content goes straight into read_content) without guessing.
const nullableString = { type: ['string', 'null'] }
const ENTRIES_SCHEMA = {
  properties: {
    entries: {
      items: {
        properties: {
          date: nullableString,
          href: nullableString,
          kind: { type: 'string' },
          latestVersion: nullableString,
          path: { type: 'string' },
          summary: { type: 'string' },
          tags: { items: { type: 'string' }, type: 'array' },
          title: { type: 'string' },
        },
        required: ['kind', 'path', 'summary', 'title'],
        type: 'object',
      },
      type: 'array',
    },
  },
  type: 'object',
}
const BODY_SCHEMA = {
  properties: {
    body: { type: 'string' },
    path: { type: 'string' },
    title: { type: 'string' },
    truncated: { type: 'boolean' },
  },
  type: 'object',
}

export function createAgentTools(deps: AgentToolDeps): AgentTool[] {
  const tools: AgentTool[] = [
    {
      annotations: { readOnlyHint: true },
      description: 'Every project, post, or lab experiment on this site, with its path, link, and latest version.',
      execute: async (input) => {
        const kind = inputOptionalKind(input)
        if (!kind || !LISTABLE_KINDS.has(kind)) return error('kind must be one of: project, post, lab')
        return { entries: filterEntries(deps.manifest, kind) }
      },
      inputSchema: {
        additionalProperties: false,
        properties: { kind: { enum: ['project', 'post', 'lab'], type: 'string' } },
        required: ['kind'],
        type: 'object',
      },
      name: 'list_content',
      outputSchema: ENTRIES_SCHEMA,
      title: 'List content',
    },
    {
      annotations: { readOnlyHint: true },
      description: 'Find pages by title, summary, path, or tag. Start here when you do not have a path.',
      execute: async (input) => {
        const query = inputString(input, 'query', MAX_QUERY_LENGTH)
        const kind = inputOptionalKind(input)
        if (!query) return error('query must be a non-empty string')
        if (kind === null) return error('kind must be a public content kind')
        return { entries: searchEntries(deps.manifest, query, kind) }
      },
      inputSchema: {
        additionalProperties: false,
        properties: {
          kind: { enum: ['about', 'resume', 'project', 'post', 'lab'], type: 'string' },
          query: { maxLength: MAX_QUERY_LENGTH, type: 'string' },
        },
        required: ['query'],
        type: 'object',
      },
      name: 'search_content',
      outputSchema: ENTRIES_SCHEMA,
      title: 'Search content',
    },
    {
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      description: 'The full markdown behind a page, by the path the list and search tools return.',
      execute: async (input) => {
        const path = inputString(input, 'path', MAX_PATH_LENGTH)
        const allowedPaths = manifestPathSet(deps.manifest)
        if (!path || !allowedPaths.has(path)) return error('path must match a public manifest entry')
        const entry = deps.manifest.entries.find((candidate) => candidate.path === path)
        try {
          const bodies = await deps.fetchBodies([path])
          const body = bodies[path]
          if (typeof body !== 'string') return error('content body was unavailable')
          const truncated = body.length > READ_BODY_LIMIT
          return {
            body: truncated ? body.slice(0, READ_BODY_LIMIT) : body,
            path,
            title: entry?.title ?? path,
            truncated,
          }
        } catch {
          return error('content body was unavailable')
        }
      },
      inputSchema: {
        additionalProperties: false,
        properties: { path: { maxLength: MAX_PATH_LENGTH, type: 'string' } },
        required: ['path'],
        type: 'object',
      },
      name: 'read_content',
      outputSchema: BODY_SCHEMA,
      title: 'Read content',
    },
    {
      annotations: { readOnlyHint: true },
      description: 'What is new: the latest release and essay, the flagship products, and how much is here.',
      execute: async () => {
        const { flagships, labCount, latestPost, latestShip, postCount, projectCount } = deps.broadcast
        return { flagships, labCount, latestPost, latestShip, postCount, projectCount }
      },
      inputSchema: { additionalProperties: false, properties: {}, type: 'object' },
      name: 'get_site_status',
      title: 'Get site status',
    },
    {
      annotations: { readOnlyHint: false },
      description: 'Take the visitor to a page on this site, by its href.',
      execute: async (input) => {
        const href = normalizeHref(input, deps.manifest)
        if (!href) return error('href is not an allowed site route')
        deps.navigate(href)
        return { href, ok: true }
      },
      inputSchema: {
        additionalProperties: false,
        properties: { href: { maxLength: MAX_HREF_LENGTH, type: 'string' } },
        required: ['href'],
        type: 'object',
      },
      name: 'navigate',
      title: 'Navigate',
    },
    {
      annotations: { readOnlyHint: false },
      description: 'Recolor the console.',
      execute: async (input) => {
        const name = inputString(input, 'name', 24)
        if (!name || !TERMINAL_THEMES.includes(name as TerminalTheme))
          return error('name must be a known terminal theme')
        deps.setTheme(name as TerminalTheme)
        return { name, ok: true }
      },
      inputSchema: {
        additionalProperties: false,
        properties: { name: { enum: TERMINAL_THEMES, type: 'string' } },
        required: ['name'],
        type: 'object',
      },
      name: 'set_theme',
      title: 'Set terminal theme',
    },
    {
      annotations: { readOnlyHint: false },
      description:
        "Show the visitor a short message on the console's LED wall. Opens the console over the page. Letters, digits, - ! ? . and <3 only.",
      execute: async (input) => {
        const message = ledText(inputString(input, 'text', MAX_SIGN_LENGTH) ?? '')
        if (!message) return error(`text must be 1 to ${MAX_SIGN_LENGTH} characters the LED face can draw`)
        const scroll = isRecord(input) && input.scroll === true
        await deps.lightSign(message, scroll)
        return { ok: true, text: message }
      },
      inputSchema: {
        additionalProperties: false,
        properties: {
          scroll: { description: 'Slide the message across the wall instead of wrapping it.', type: 'boolean' },
          text: { maxLength: MAX_SIGN_LENGTH, type: 'string' },
        },
        required: ['text'],
        type: 'object',
      },
      name: 'light_sign',
      title: 'Light the LED wall',
    },
    {
      annotations: { debugging: true, readOnlyHint: true },
      description: "This page's load timeline in milliseconds: first byte, DOM, load, and the console coming up.",
      execute: async () => ({ events: bootTimeline(deps.manifest) }),
      inputSchema: { additionalProperties: false, properties: {}, type: 'object' },
      name: 'page_timeline',
      title: 'Page timeline',
    },
  ]

  if (isWebMcpShellEnabled()) {
    tools.push({
      annotations: { readOnlyHint: false, untrustedContentHint: true },
      description: 'Run one command in the shell session the visitor sees in the console.',
      execute: async (input, options) => {
        const line = inputString(input, 'line', MAX_SHELL_LINE_LENGTH)
        if (!line) return error(`line must be a non-empty string up to ${MAX_SHELL_LINE_LENGTH} characters`)
        try {
          const result = await deps.execShell(
            line,
            { manifest: deps.manifest, setCwd: deps.setCwd, signal: options?.signal },
            { timeoutMs: SHELL_TIMEOUT_MS },
          )
          if (result.stdout) deps.print(text(result.stdout))
          if (result.stderr) deps.print(text(result.stderr, 'stderr'), 'stderr')
          return capShellOutput(result)
        } catch (err) {
          if (isShellTimeout(err)) return error('shell command timed out')
          if (isAbortError(err)) return error('shell command was cancelled')
          if (isShellUnavailable(err)) return error('shell is unavailable')
          return error('shell command failed')
        }
      },
      inputSchema: {
        additionalProperties: false,
        properties: { line: { maxLength: MAX_SHELL_LINE_LENGTH, type: 'string' } },
        required: ['line'],
        type: 'object',
      },
      name: 'run_shell',
      title: 'Run shell command',
    })
  }

  return tools
}

/**
 * Offer the tools to the browser's agent, telling `onCall` about each use so
 * the visitor can see it. Returns the function that withdraws them.
 */
export function registerAgentTools(
  tools: readonly AgentTool[],
  onCall: (name: string, input: ModelContextToolInput) => void,
): () => void {
  const modelContext = getModelContext()
  if (!modelContext) return () => {}

  const controller = new AbortController()
  const registered = Promise.allSettled(
    tools.map((tool) =>
      modelContext.registerTool(
        {
          ...tool,
          execute: async (given, options) => {
            // A tool that takes nothing may be called with nothing.
            const input = given ?? {}
            const start = performance.now()
            onCall(tool.name, input)
            try {
              return await tool.execute(input, options)
            } finally {
              trace('agent', tool.name, start)
            }
          },
        },
        { signal: controller.signal },
      ),
    ),
  )
  modelContext.waitForToolsUntil?.(registered)
  void registered.then((results) => {
    if (controller.signal.aborted) return
    for (const [i, result] of results.entries()) {
      if (result.status === 'rejected') console.warn(`WebMCP: ${tools[i].name} was not registered`, result.reason)
    }
  })

  return () => controller.abort()
}
