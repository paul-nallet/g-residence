import type { Html } from 'effect/ui/html'

const inline = <M>(h: Html.H<M>, text: string) => {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    return part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? h.strong.key(String(index)).children(part.slice(2, -2))
      : part
  })
}

const isItem = (line: string) => /^\s*([-*]|\d+\.)\s+/.test(line)

export const Markdown = <M>(h: Html.H<M>, text: string) => {
  return text
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map((block, index) => {
      const lines = block.split('\n')
      if (lines.every(isItem)) {
        return h.ul.key(String(index)).children(
          lines.map((line, item) => {
            return h.li.key(String(item)).children(inline(h, line.replace(/^\s*([-*]|\d+\.)\s+/, '')))
          }),
        )
      }
      const heading = /^#{1,6}\s+/.test(block)
      const body = heading ? block.replace(/^#{1,6}\s+/, '') : block
      return h.p.key(String(index)).children(heading ? h.strong.children(inline(h, body)) : inline(h, body))
    })
}
