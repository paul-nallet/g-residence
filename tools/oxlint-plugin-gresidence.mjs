/**
 * Lint rules of this repository, loaded by oxlint.config.ts as a JS plugin.
 *
 * `gresidence/schema-data`: data is declared once, as a Schema, and its
 * type derived from it (`type X = typeof X.Type`). A hand-written `interface`
 * or object `type` whose members are only data is reported. Shapes with
 * behaviour (functions, Effects, Streams, other runtime handles) are service
 * contracts and stay as they are; so do generic shapes and option bags
 * (`*Options`). A shape a Schema can't express says why in a disable comment.
 */

// Namespaces whose types are runtime handles, not data.
const handles = new Set([
  'Effect',
  'Stream',
  'Layer',
  'Queue',
  'PubSub',
  'Ref',
  'SubscriptionRef',
  'Scope',
  'Fiber',
  'Deferred',
  'Semaphore',
  'Context',
  'Renderer',
  'Schedule',
])

const behaviour = new Set([
  'TSFunctionType',
  'TSConstructorType',
  'TSMethodSignature',
  'TSCallSignatureDeclaration',
  'TSConstructSignatureDeclaration',
])

// Whether a type mentions a function or a runtime handle anywhere inside.
const hasBehaviour = node => {
  if (node === null || typeof node !== 'object') return false
  if (Array.isArray(node)) return node.some(hasBehaviour)
  if (behaviour.has(node.type)) return true
  if (
    node.type === 'TSTypeReference' &&
    node.typeName?.type === 'TSQualifiedName' &&
    node.typeName.left?.type === 'Identifier' &&
    handles.has(node.typeName.left.name)
  )
    return true
  for (const [key, value] of Object.entries(node))
    if (key !== 'parent' && key !== 'loc' && key !== 'range' && hasBehaviour(value)) return true
  return false
}

const rule = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Déclarer une donnée en Schema et en dériver le type.' },
  },
  create(context) {
    const check = (node, name, members, typeParameters) => {
      if (typeParameters) return
      if (name.endsWith('Options')) return
      if (hasBehaviour(members)) return
      context.report({
        node,
        message: `\`${name}\` est une donnée : la déclarer en Schema et en dériver le type (\`type ${name} = typeof ${name}.Type\`).`,
      })
    }
    return {
      TSInterfaceDeclaration(node) {
        check(node, node.id.name, [node.body, node.extends ?? []], node.typeParameters)
      },
      TSTypeAliasDeclaration(node) {
        if (node.typeAnnotation?.type !== 'TSTypeLiteral') return
        check(node, node.id.name, node.typeAnnotation, node.typeParameters)
      },
    }
  },
}

export default { meta: { name: 'gresidence' }, rules: { 'schema-data': rule } }
