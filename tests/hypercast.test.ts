// The dev.to syndication skill, run the way its SKILL.md says to run it. Dry
// runs only: nothing here touches the network.

import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { getMarkdownSlugs, resolveMarkdownFile } from '@/lib/contentCollections'

const SCRIPTS = ['.claude/skills/hypercast/scripts/publish.sh', '.agents/skills/hypercast/scripts/publish.sh']

function dryRun(script: string, slug: string) {
  return JSON.parse(execFileSync('bash', [script, slug, '--dry-run'], { encoding: 'utf-8', stdio: 'pipe' })).article
}

describe('hypercast', () => {
  it('finds every post by its public slug and links back to the live URL', async () => {
    for (const slug of await getMarkdownSlugs('posts')) {
      const article = dryRun(SCRIPTS[0], slug)
      expect(article.title).toBeTruthy()
      expect(article.published).toBe(false)
      expect(article.canonical_url).toBe(`https://hyperbliss.tech/blog/${slug}/`)
    }
  })

  it('takes a dated filename too, from either copy of the skill', async () => {
    const slug = 'terminal-renaissance'
    const filename = (await resolveMarkdownFile('posts', slug)).replace(/^posts\/|\.md$/g, '')
    expect(filename).not.toBe(slug)
    for (const script of SCRIPTS) {
      expect(dryRun(script, filename)).toEqual(dryRun(script, slug))
    }
  })

  it('names the available posts when nothing matches', () => {
    expect(() => dryRun(SCRIPTS[0], 'no-such-post')).toThrow(/Post not found: no-such-post.*terminal-renaissance/)
  })
})
