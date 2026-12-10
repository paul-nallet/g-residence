import { useEffect, useSyncExternalStore } from 'react'

let current = ''
const listeners = new Set<() => void>()
export const publishCrumb = (label: string) => {
  current = label
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useCrumb = () => useSyncExternalStore(subscribe, () => current)
export const useDetailCrumb = (label: string) => {
  return useEffect(() => {
    publishCrumb(label)
    return () => publishCrumb('')
  }, [label])
}
