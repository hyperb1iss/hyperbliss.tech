import { styled } from '../../../styled-system/jsx'

const Prompt = styled.span`
  flex-shrink: 0;
  font-family: var(--font-mono);
  white-space: pre;
  user-select: none;

  & .u { color: var(--term-accent); }
  & .h { color: var(--term-accent-3); }
  & .p { color: var(--term-accent-2); }
  & .s { color: var(--term-faint); }

  &[data-user='agent'] .u { color: var(--term-accent-2); }
`

/** Who is typing: the visitor, or a browser agent working beside them. */
export type PromptUser = 'guest' | 'agent'

export default function PromptLabel({ cwd, user = 'guest' }: { cwd: string; user?: PromptUser }) {
  return (
    <Prompt aria-hidden="true" data-user={user}>
      <span className="u">{user}</span>
      <span className="s">@</span>
      <span className="h">hyperbliss</span>
      <span className="s">:</span>
      <span className="p">{cwd}</span>
      <span className="s">$ </span>
    </Prompt>
  )
}
