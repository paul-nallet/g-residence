import { Schema } from 'effect'

import type { IconNode } from '../components/Icon.ts'
import type { Me } from '../../src/domain/accounts.ts'

export type CommandIcon = IconNode

export type CommandContext = {
  readonly me: Me
  readonly canOpen: (section: string) => boolean
}

export type CommandValues = Readonly<Record<string, string>>
export const CommandCheck = Schema.Struct({ isValid: Schema.Boolean, text: Schema.String })
export type CommandCheck = typeof CommandCheck.Type

export type CommandField = {
  readonly id: string
  readonly label: string
  readonly isOptional?: boolean | undefined
  readonly describe?: ((input: string, values: CommandValues) => CommandCheck) | undefined
}

export type CommandForm = {
  readonly fields: readonly [CommandField, ...CommandField[]]
  readonly values?: CommandValues | undefined
  readonly submit: (values: CommandValues) => Promise<string>
}

// oxlint-disable-next-line gresidence/schema-data -- l’icône est un IconNode de lucide, sans Schema
type ActionBase = { readonly id: string; readonly title: string; readonly icon?: CommandIcon | undefined }
export type CommandAction = ActionBase &
  (
    | { readonly kind: 'open'; readonly href: string }
    | { readonly kind: 'push'; readonly view: CommandView }
    | { readonly kind: 'form'; readonly form: CommandForm }
    | { readonly kind: 'run'; readonly run: () => Promise<string> }
  )

// oxlint-disable-next-line gresidence/schema-data -- porte des actions avec fonctions, inexprimables en Schema
export type CommandItem = {
  readonly id: string
  readonly title: string
  readonly subtitle?: string | undefined
  readonly keywords?: readonly string[] | undefined
  readonly icon: CommandIcon
  readonly actions: readonly [CommandAction, ...CommandAction[]]
}

// oxlint-disable-next-line gresidence/schema-data -- regroupe des CommandItem porteurs de fonctions
export type CommandGroup = { readonly title: string; readonly items: readonly CommandItem[] }

export type CommandView = {
  readonly id: string
  readonly kind: 'list' | 'actions' | 'form'
  readonly title: string
  readonly icon: CommandIcon
  readonly placeholder: string
  readonly search: (query: string) => Promise<readonly CommandGroup[]> | readonly CommandGroup[]
}

export type CommandPlugin = {
  readonly id: string
  readonly title: string
  readonly icon: CommandIcon
  readonly isAvailable: (context: CommandContext) => boolean
  readonly search: (query: string, context: CommandContext) => Promise<readonly CommandItem[]> | readonly CommandItem[]
  readonly suggestions?: ((context: CommandContext) => readonly CommandItem[]) | undefined
  readonly commands?: ((context: CommandContext) => readonly CommandItem[]) | undefined
  readonly fallbacks?: ((query: string, context: CommandContext) => readonly CommandItem[]) | undefined
  readonly scope?: { readonly keywords: readonly string[]; readonly placeholder: string } | undefined
}
