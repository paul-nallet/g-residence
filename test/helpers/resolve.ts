import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, nextResolve) {
    const generated = context.parentURL?.includes('/styled-system/') && specifier.startsWith('.')
    if (generated && !/\.[cm]?js$/.test(specifier)) {
      try {
        return nextResolve(specifier + '.js', context)
      } catch {
        return nextResolve(specifier + '/index.js', context)
      }
    }
    return nextResolve(specifier, context)
  },
})
