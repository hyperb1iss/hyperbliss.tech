// What this page is really running on, read from the browser. Shared by
// neofetch, dmesg, uname and free in the console, by the agents' timeline tool,
// and by the devtools API, so they can never disagree.

import type { Manifest } from '@/lib/terminal/types'

/** The browser engine and version, read from the user agent. */
export function engine(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  const hit =
    ua.match(/(Firefox)\/([\d.]+)/) ??
    ua.match(/(Edg)\/([\d.]+)/) ??
    ua.match(/(Chrome)\/([\d.]+)/) ??
    ua.match(/Version\/([\d.]+).*(Safari)/)
  if (!hit) return 'browser'
  const [name, version] = hit[2] === 'Safari' ? [hit[2], hit[1]] : [hit[1], hit[2]]
  return `${name === 'Edg' ? 'Edge' : name}/${version.split('.')[0]}`
}

export function platform(): string {
  if (typeof navigator === 'undefined') return 'web'
  const hints = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
  return hints?.platform || navigator.platform || 'web'
}

/** How long this page has been open, as uptime prints it. */
export function sessionAge(): string {
  const mins = Math.floor((typeof performance === 'undefined' ? 0 : performance.now()) / 60000)
  if (mins < 1) return 'less than a minute'
  if (mins < 60) return `${mins} min`
  return `${Math.floor(mins / 60)}:${(mins % 60).toString().padStart(2, '0')}`
}

/**
 * The chip's own name out of a WebGL renderer string. Chrome wraps it as
 * "ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)";
 * Safari and Firefox mostly give the bare name.
 */
export function gpuName(renderer: string): string {
  const angle = renderer.match(/^ANGLE \([^,]+, (.+?)(?:, [^,]*)?\)$/)?.[1] ?? renderer
  return angle
    .replace(/^ANGLE Metal Renderer: /, '')
    .replace(/ (?:Direct3D|OpenGL|Vulkan|\(0x).*$/, '')
    .replace(/\((?:R|TM)\)/g, '')
    .trim()
}

let gpuCache: string | null | undefined

/** The graphics chip, or null when the browser keeps it private. Asked once per page. */
export function gpu(): string | null {
  if (gpuCache !== undefined) return gpuCache
  const gl = document.createElement('canvas').getContext('webgl')
  const info = gl?.getExtension('WEBGL_debug_renderer_info')
  const renderer = gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  gpuCache = typeof renderer === 'string' && renderer ? gpuName(renderer) : null
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return gpuCache
}

export interface Heap {
  used: number
  limit: number
}

/** The tab's JavaScript heap in bytes, where the browser shares it (Chromium). */
export function heap(): Heap | null {
  const memory = (performance as Performance & { memory?: { jsHeapSizeLimit: number; usedJSHeapSize: number } }).memory
  return memory ? { limit: memory.jsHeapSizeLimit, used: memory.usedJSHeapSize } : null
}

export const megabytes = (bytes: number): number => Math.round(bytes / 1048576)

/** The framework serving the page. Next leaves its version on the window. */
export function framework(): string | null {
  const next = (window as Window & { next?: { version?: string } }).next
  return next?.version ? `Next.js ${next.version}` : null
}

export interface BootEvent {
  /** Milliseconds since navigation started. */
  at: number
  event: string
}

/** This page's real load, as the browser timed it. */
export function bootTimeline(manifest: Manifest): BootEvent[] {
  const nav = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
  const bytes = manifest.entries.reduce((sum, e) => sum + e.bytes, 0)
  const loaded = nav?.loadEventEnd || nav?.domContentLoadedEventEnd || 0
  const events: BootEvent[] = [{ at: 0, event: `hyperbliss console booting on ${engine()} (${platform()})` }]
  if (nav) {
    events.push({ at: nav.responseStart, event: 'net: first byte' })
    events.push({ at: nav.domInteractive, event: 'dom: interactive' })
    if (nav.loadEventEnd) {
      const kb = nav.transferSize ? `, ${Math.round(nav.transferSize / 1024)} kB document` : ''
      events.push({ at: nav.loadEventEnd, event: `page: load complete${kb}` })
    }
  }
  events.push({ at: loaded, event: `display: ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}x` })
  if (navigator.hardwareConcurrency)
    events.push({ at: loaded, event: `cpu: ${navigator.hardwareConcurrency} logical cores` })
  if (document.fonts) events.push({ at: loaded, event: `fonts: ${document.fonts.size} faces` })
  events.push({
    at: loaded,
    event: `vfs: mounted ${manifest.entries.length} files (${Math.round(bytes / 1024)} kB) at /`,
  })
  events.push({
    at: loaded,
    event: `theme: ${document.documentElement.getAttribute('data-terminal-theme') ?? 'silk'}`,
  })
  return events
}
