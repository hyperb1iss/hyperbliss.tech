import type { Element, ElementContent, Root, RootContent } from 'hast'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import rehypeStringify from 'rehype-stringify'
import { remark } from 'remark'
import remarkGfm from 'remark-gfm'
import remarkRehype from 'remark-rehype'
import { parseImageMeta } from './imageMeta'

// Footnote ids are already prefixed when the markdown is converted, so the
// sanitizer must not prefix them again (same reason as MarkdownRenderer).
const sanitizeSchema = { ...defaultSchema, clobberPrefix: '' }

const isElement = (node: RootContent | ElementContent | undefined, tagName: string): node is Element =>
  node?.type === 'element' && node.tagName === tagName

const textNode = (value: string): ElementContent => ({ type: 'text', value })

const element = (tagName: string, properties: Element['properties'], children: ElementContent[]): Element => ({
  children,
  properties,
  tagName,
  type: 'element',
})

/** A feed reader shows the entry away from the site, so every URL has to carry its origin. */
function absolute(value: unknown, pageUrl: string): string | undefined {
  if (typeof value !== 'string' || !URL.canParse(value, pageUrl)) return undefined
  return new URL(value, pageUrl).href
}

const isMermaid = (node: Element): boolean => {
  const code = node.children[0]
  const className = isElement(code, 'code') ? code.properties.className : undefined
  return Array.isArray(className) && className.includes('language-mermaid')
}

function adaptElement(node: Element, pageUrl: string): Element {
  if (node.tagName === 'p') {
    const meaningful = node.children.filter((child) => child.type !== 'text' || child.value.trim() !== '')
    const [image] = meaningful
    if (meaningful.length === 1 && isElement(image, 'img')) {
      const { caption } = parseImageMeta(image.properties.alt as string, image.properties.title as string)
      const figure = [adaptElement(image, pageUrl)]
      return element('figure', {}, caption ? [...figure, element('figcaption', {}, [textNode(caption)])] : figure)
    }
  }

  if (node.tagName === 'img') {
    const { alt } = parseImageMeta(node.properties.alt as string, undefined)
    return element('img', { alt, src: absolute(node.properties.src, pageUrl) }, [])
  }

  // Diagrams are drawn by a script on the page; a reader would show the source.
  if (node.tagName === 'pre' && isMermaid(node)) {
    return element('p', {}, [element('a', { href: pageUrl }, [textNode('See the diagram on the site')])])
  }

  const properties =
    node.tagName === 'a' ? { ...node.properties, href: absolute(node.properties.href, pageUrl) } : node.properties
  return {
    ...node,
    children: node.children.map((child) => (child.type === 'element' ? adaptElement(child, pageUrl) : child)),
    properties,
  }
}

const rehypeFeed = (pageUrl: string) => () => (tree: Root) => ({
  ...tree,
  children: tree.children.map((child) => (child.type === 'element' ? adaptElement(child, pageUrl) : child)),
})

/** Markdown as the self-contained HTML a feed reader expects in content:encoded. */
export async function renderFeedHtml(markdown: string, pageUrl: string): Promise<string> {
  const file = await remark()
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSanitize, sanitizeSchema)
    .use(rehypeFeed(pageUrl))
    .use(rehypeStringify)
    .process(markdown)
  return String(file)
}
