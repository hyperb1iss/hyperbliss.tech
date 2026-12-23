// `mcp`: the tools this page hands to a browser agent, and a way to call one by
// hand. Works in every browser; WebMCP only decides whether an agent sees them.

import { styled } from '../../../../styled-system/jsx'
import { registry } from '../registry'
import { text } from '../render'
import type { TerminalContext } from '../types'
import { type AgentTool, getModelContext, isWebMcpEnabled } from '../webmcp'
import { Accent, Block, Heading, Muted, Pink } from './ui'

const Tools = styled.dl`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 2rem;
  margin: 0;

  & dt { margin: 0; color: var(--term-accent); }
  & dt span { color: var(--term-faint); }
  & dd { margin: 0; color: var(--term-soft); }

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
    & dd { margin-bottom: 0.6rem; }
  }
`

interface ObjectSchema {
  properties?: Record<string, { type?: string }>
  required?: string[]
}

const schemaOf = (tool: AgentTool) => (tool.inputSchema ?? {}) as ObjectSchema

/**
 * Arguments as they are typed: `query=rust kind=post`, or just the words when
 * the tool has one thing it needs.
 */
export function toolInput(tool: AgentTool, args: string[]): Record<string, unknown> {
  const { properties = {}, required = [] } = schemaOf(tool)
  const input: Record<string, unknown> = {}
  const loose: string[] = []
  for (const arg of args) {
    const split = arg.indexOf('=')
    const key = arg.slice(0, split)
    if (split < 1 || !(key in properties)) loose.push(arg)
    else input[key] = properties[key].type === 'boolean' ? arg.slice(split + 1) !== 'false' : arg.slice(split + 1)
  }
  const wanted = required.find((name) => !(name in input))
  if (wanted && loose.length > 0) input[wanted] = loose.join(' ')
  return input
}

/** `query, kind?`: what it needs, then what it takes. */
function signature(tool: AgentTool): string {
  const { properties = {}, required = [] } = schemaOf(tool)
  const optional = Object.keys(properties).filter((name) => !required.includes(name))
  return [...required, ...optional.map((name) => `${name}?`)].join(', ')
}

async function status(): Promise<string> {
  if (!isWebMcpEnabled()) return 'WebMCP is off in this build; they still run from here'
  const modelContext = getModelContext()
  if (!modelContext) return 'this browser has no WebMCP; they still run from here'
  try {
    return `WebMCP is on: ${(await modelContext.getTools()).length} registered with this browser`
  } catch {
    return 'WebMCP is here, but the browser would not list its tools'
  }
}

async function list(ctx: TerminalContext) {
  const where = await status()
  return (
    <Block>
      <Heading>{ctx.tools.length} tools for browser agents</Heading>
      <div>
        <Muted>{where}</Muted>
      </div>
      <Tools>
        {ctx.tools.map((tool) => (
          <div key={tool.name} style={{ display: 'contents' }}>
            <dt>
              {tool.name}
              <span>({signature(tool)})</span>
            </dt>
            <dd>{tool.description}</dd>
          </div>
        ))}
      </Tools>
      <div>
        <Muted>call one: </Muted>
        <Accent>mcp search_content rust</Accent>
        <Muted> · </Muted>
        <Pink>mcp list_content kind=lab</Pink>
      </div>
    </Block>
  )
}

registry.register({
  aliases: ['agent', 'webmcp'],
  group: 'meta',
  name: 'mcp',
  run: async (args, ctx) => {
    const [name, ...rest] = args
    if (!name) return list(ctx)
    const tool = ctx.tools.find((candidate) => candidate.name === name)
    if (!tool) return text(`mcp: no tool called '${name}' (type mcp for the list)`, 'stderr')
    const result = await tool.execute(toolInput(tool, rest), { signal: ctx.signal ?? new AbortController().signal })
    return text(JSON.stringify(result, null, 2))
  },
  summary: 'the tools browser agents get here, and how to call them',
  usage: 'mcp [tool] [key=value ...]',
})
