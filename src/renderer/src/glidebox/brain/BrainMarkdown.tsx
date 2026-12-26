import { createContext, memo, useContext, useDeferredValue } from 'react'
import type { Components } from 'react-markdown'
import type { CommentMarkdownExtension } from '@/components/comment-markdown/CommentMarkdown'
import { CommentMarkdownAsync } from '@/components/comment-markdown/comment-markdown-lazy'

const LINK = '#brain='
// As in brainLinks: no part takes a `[`, or a line of many brackets takes minutes.
const BRACKETS = /\[\[([^[\]|#\n]+)(?:#[^[\]|\n]*)?(?:\|([^[\]\n]*))?\]\]/g

type Node = { type: string; value?: string; url?: string; children?: Node[] }

/** Turns `[[name]]` and `[[name|shown]]` into links; code and other links keep their brackets. */
function linkBrackets(tree: Node): void {
  if (!tree.children || tree.type === 'link') {
    return
  }
  tree.children = tree.children.flatMap((child): Node[] => {
    if (child.type !== 'text' || !child.value?.includes('[[')) {
      linkBrackets(child)
      return [child]
    }
    const parts: Node[] = []
    let end = 0
    for (const match of child.value.matchAll(BRACKETS)) {
      const [whole, target, shown] = match
      const name = target.trim()
      parts.push(
        { type: 'text', value: child.value.slice(end, match.index) },
        {
          type: 'link',
          url: `${LINK}${encodeURIComponent(name)}`,
          children: [{ type: 'text', value: shown?.trim() || name }]
        }
      )
      end = match.index + whole.length
    }
    return [...parts, { type: 'text', value: child.value.slice(end) }]
  })
}

export type BracketLinks = {
  /** The ref a name stands for; undefined when nothing has it. */
  find: (name: string) => string | undefined
  open: (ref: string) => void
  create: (name: string) => void
}

const Links = createContext<BracketLinks | null>(null)

function bracketName(href: string | undefined): string | null {
  try {
    return href?.startsWith(LINK) ? decodeURIComponent(href.slice(LINK.length)) : null
  } catch {
    return null
  }
}

function BracketLink({
  name,
  children
}: {
  name: string
  children?: React.ReactNode
}): React.JSX.Element {
  const links = useContext(Links)
  const ref = links?.find(name)
  if (!links) {
    return <span>{children}</span>
  }
  return ref ? (
    <button type="button" className="gbb-link" onClick={() => links.open(ref)}>
      {children}
    </button>
  ) : (
    <button
      type="button"
      className="gbb-link"
      data-missing=""
      title={`Nothing is called “${name}”. Create note`}
      onClick={() => links.create(name)}
    >
      {children}
    </button>
  )
}

const OWN: Components = {
  a: ({ href, children }) => {
    const name = bracketName(href)
    return name === null ? (
      <a href={href} target="_blank" rel="noreferrer" className="gbb-link">
        {children}
      </a>
    ) : (
      <BracketLink name={name}>{children}</BracketLink>
    )
  },
  // A note is text; a picture in it would be fetched from wherever it points.
  img: ({ alt, src }) => <span className="gbb-picture">Picture: {alt || String(src ?? '')}</span>
}

/** Text from outside may try to trick the reader, so every link shows where it really goes. */
const OUTSIDE: Components = {
  a: ({ href, children }) => {
    const name = bracketName(href)
    return name === null ? (
      <span>
        {children} <code className="gbb-address">{href}</code>
      </span>
    ) : (
      <span>{children}</span>
    )
  },
  img: ({ alt, src }) => (
    <span className="gbb-picture">
      Picture, not loaded: {alt} <code className="gbb-address">{String(src ?? '')}</code>
    </span>
  )
}

const extension = (components: Components): CommentMarkdownExtension => ({
  remarkPlugins: [() => (tree: Node) => linkBrackets(tree)],
  sanitizeAttributes: {},
  components
})
// Stable, or every draw would build the text anew.
const OWN_TEXT = extension(OWN)
const OUTSIDE_TEXT = extension(OUTSIDE)

export const BrainMarkdown = memo(function BrainMarkdown({
  text,
  links = null,
  outside = false
}: {
  text: string
  links?: BracketLinks | null
  outside?: boolean
}): React.JSX.Element {
  // A long text is drawn after the page around it, so choosing the next entry never waits for it.
  const shown = useDeferredValue(text, '')
  return (
    <Links.Provider value={links}>
      <CommentMarkdownAsync
        content={shown}
        variant="document"
        className="gbb-text"
        extension={outside ? OUTSIDE_TEXT : OWN_TEXT}
        renderMermaid={!outside}
        unknownHtmlAsText
      />
    </Links.Provider>
  )
})
