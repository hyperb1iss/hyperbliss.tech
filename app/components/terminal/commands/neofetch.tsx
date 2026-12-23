// neofetch: the mark beside the machine it is running on, the way neofetch
// draws one. The top half is this browser, the bottom half is the company:
// the newest release and essay, the flagship products, and the counts.

import { COMMIT } from '@/lib/build'
import { BASE_URL } from '@/lib/company'
import type { Broadcast } from '@/lib/terminal/types'
import { styled } from '../../../../styled-system/jsx'
import HyperCube from '../HyperCube'
import { engine, framework, gpu, heap, megabytes, platform, sessionAge } from '../machine'
import { registry } from '../registry'
import type { TerminalContext } from '../types'
import { getModelContext } from '../webmcp'
import { TermLink } from './ui'

const Wrap = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1.6rem 3.6rem;
  padding: 0.8rem 0;
`

const Panel = styled.div`
  flex: 1 1 30rem;
  min-width: 0;
`

const Host = styled.div`
  font-weight: var(--font-bold);
  color: var(--term-accent);

  & span { color: var(--term-faint); }
  & b { color: var(--term-accent-2); }
`

const Facts = styled.dl`
  display: grid;
  /* The longest key, spelled out, so the two halves share one column line. */
  grid-template-columns: 8ch minmax(0, 1fr);
  column-gap: 1.6rem;
  margin: 0.4rem 0 0;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(244, 240, 255, 0.16);

  & + & { margin-top: 0.8rem; }
  & dt { margin: 0; color: var(--term-accent-2); }
  & dd { margin: 0; color: var(--term-ink); }
`

const Swatches = styled.div`
  display: flex;
  margin-top: 1.4rem;

  & span {
    width: 2.8rem;
    height: 1.4rem;
  }
`

const SWATCHES = [
  '--led-3',
  '--led-4',
  '--led-1',
  '--led-2',
  '--term-accent-2',
  '--term-accent-3',
  '--term-soft',
  '--term-ink',
]

function Fact({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <>
      <dt>{k}</dt>
      <dd>{children}</dd>
    </>
  )
}

function Machine({ ctx }: { ctx: TerminalContext }) {
  const kernel = [framework(), COMMIT].filter(Boolean).join(' · ')
  const chip = gpu()
  const memory = heap()
  const cores = navigator.hardwareConcurrency
  return (
    <Facts>
      <Fact k="os">
        {engine().replace('/', ' ')} on {platform()}
      </Fact>
      {kernel && <Fact k="kernel">{kernel}</Fact>}
      <Fact k="uptime">{sessionAge()}</Fact>
      <Fact k="display">
        {window.screen.width}x{window.screen.height} @{window.devicePixelRatio}x
      </Fact>
      {cores && <Fact k="cpu">{cores} cores</Fact>}
      {chip && <Fact k="gpu">{chip}</Fact>}
      {memory && (
        <Fact k="memory">
          {megabytes(memory.used)} MB / {megabytes(memory.limit)} MB
        </Fact>
      )}
      <Fact k="shell">just-bash, {ctx.manifest.entries.length} files mounted</Fact>
      {getModelContext() && <Fact k="agents">WebMCP, {ctx.tools.length} tools</Fact>}
    </Facts>
  )
}

function Company({ broadcast: b, navigate }: { broadcast: Broadcast; navigate: (href: string) => void }) {
  return (
    <Facts>
      {b.latestShip && (
        <Fact k="release">
          <TermLink href={b.latestShip.url} navigate={navigate}>
            {b.latestShip.project} v{b.latestShip.version}
          </TermLink>
        </Fact>
      )}
      {b.latestPost && (
        <Fact k="essay">
          <TermLink href={b.latestPost.href} navigate={navigate}>
            {b.latestPost.title}
          </TermLink>
        </Fact>
      )}
      {b.flagships.length > 0 && (
        <Fact k="products">
          {b.flagships.map((f, i) => (
            <span key={f.href}>
              {i > 0 && ' · '}
              <TermLink href={f.href} navigate={navigate}>
                {f.title}
              </TermLink>
            </span>
          ))}
        </Fact>
      )}
      <Fact k="content">{`${b.projectCount} projects · ${b.postCount} posts · ${b.labCount} lab`}</Fact>
    </Facts>
  )
}

registry.register({
  aliases: ['sysinfo', 'fastfetch'],
  group: 'content',
  name: 'neofetch',
  run: (_args, ctx) => (
    <Wrap>
      <HyperCube />
      <Panel>
        <Host>
          guest<span>@</span>
          <b>{new URL(BASE_URL).host}</b>
        </Host>
        <Machine ctx={ctx} />
        <Company broadcast={ctx.broadcast} navigate={ctx.navigate} />
        <Swatches aria-hidden="true">
          {SWATCHES.map((token) => (
            <span key={token} style={{ background: `var(${token})` }} />
          ))}
        </Swatches>
      </Panel>
    </Wrap>
  ),
  summary: 'this machine and this company, at a glance',
})
