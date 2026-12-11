let current = ''
const listeners = new Set<(label: string) => void>()

export const publishCrumb = (label: string) => {
  current = label
  for (const listener of listeners) listener(label)
}

export const subscribeCrumb = (listener: (label: string) => void) => {
  listeners.add(listener)
  listener(current)
  return () => {
    listeners.delete(listener)
  }
}
