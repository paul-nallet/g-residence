import type { Role } from '../../src/domain/accounts.ts'

export const roleLabels: Record<Role, string> = { admin: 'Administrateur', manager: 'Gestionnaire', cleaner: 'Ménage' }
export const roleOptions = (['admin', 'manager', 'cleaner'] as const).map(value => ({
  value,
  label: roleLabels[value],
}))
