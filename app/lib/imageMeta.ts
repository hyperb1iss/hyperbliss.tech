/**
 * Reads the placement keyword and caption out of a markdown image. The
 * authoring syntax is documented on MarkdownFigure. This lives apart from that
 * component because the RSS feed parses the same images on the server, where a
 * function exported from a client module cannot be called.
 */

export type Placement = 'wide' | 'full' | 'text' | 'left' | 'right'

const PLACEMENTS = new Set<Placement>(['wide', 'full', 'text', 'left', 'right'])

export interface ParsedImageMeta {
  placement: Placement
  alt: string
  caption?: string
}

export function parseImageMeta(rawAlt: string | undefined, rawTitle: string | undefined): ParsedImageMeta {
  const alt = rawAlt ?? ''
  const match = alt.match(/^\s*\[([a-zA-Z]+)\]\s*([\s\S]*)$/)

  let placement: Placement = 'text'
  let cleanAlt = alt
  if (match) {
    const token = match[1].toLowerCase() as Placement
    if (PLACEMENTS.has(token)) {
      placement = token
      cleanAlt = match[2]
    }
  }
  cleanAlt = cleanAlt.trim()

  const title = rawTitle?.trim()
  const caption = title || cleanAlt || undefined

  return { alt: cleanAlt, caption, placement }
}
