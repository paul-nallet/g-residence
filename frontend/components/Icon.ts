import type { IconNode } from 'lucide'
import type { Html } from 'effect/ui/html'

export type { IconNode }

const shape = <M>(h: Html.H<M>, [tag, attrs]: IconNode[number]) => {
  const values = Object.fromEntries(Object.entries(attrs).map(([name, value]) => [name, String(value)]))
  switch (tag) {
    case 'circle':
      return h.circle.attrs(values)
    case 'ellipse':
      return h.ellipse.attrs(values)
    case 'line':
      return h.line.attrs(values)
    case 'polygon':
      return h.polygon.attrs(values)
    case 'polyline':
      return h.polyline.attrs(values)
    case 'rect':
      return h.rect.attrs(values)
    default:
      return h.path.attrs(values)
  }
}

export const Icon = <M>(h: Html.H<M>, icon: IconNode, label?: string) => {
  return h.svg
    .attrs({
      'viewBox': '0 0 24 24',
      'fill': 'none',
      'stroke': 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      ...(label ? { 'role': 'img', 'aria-label': label } : { 'aria-hidden': 'true' }),
    })
    .children(icon.map(node => shape(h, node)))
}
