// Any page of the site, set for a terminal. netlify/edge-functions/terminal.ts
// sends curl here from the page's own address.

import { ansiPage } from '@/lib/ansi'
import { getVirtualFsBodies } from '@/lib/terminal/fsBodies'
import { getTerminalData } from '@/lib/terminal/getTerminalData'

const HEADERS = {
  // Never stored: this stands in for an HTML page at the same address, and a
  // cache that mixed the two up would hand escape codes to a browser.
  'Cache-Control': 'no-store',
  'Content-Type': 'text/plain; charset=utf-8',
  'X-Robots-Tag': 'noindex',
}

export async function GET(_request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params
  const page = await ansiPage(path, await getTerminalData(), async (file) => (await getVirtualFsBodies([file]))[file])
  return page === null
    ? new Response(`nothing at /${path.join('/')}\n`, { headers: HEADERS, status: 404 })
    : new Response(page, { headers: HEADERS })
}
