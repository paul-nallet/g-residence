import { Hex } from 'effect/encoding'
import { Effect, Schema } from 'effect'
import { Digest, Kdf } from 'effect/crypto'

import { addDays, appointmentInstant, shiftMonth } from '../src/domain/rules.ts'

export const SEED_PASSWORD = 'Demo-GResidence-2026'
export const SEED_ACCOUNTS = [
  { id: 'seed-user-admin', email: 'admin@gresidence.test', name: 'Camille Martin', role: 'admin' },
  { id: 'seed-user-manager', email: 'gestion@gresidence.test', name: 'Julien Morel', role: 'manager' },
  { id: 'seed-user-cleaner-1', email: 'menage1@gresidence.test', name: 'Fatou Diallo', role: 'cleaner' },
  { id: 'seed-user-cleaner-2', email: 'menage2@gresidence.test', name: 'Marc Lefèvre', role: 'cleaner' },
] as const

type Value = string | number | null

const encoder = new TextEncoder()
const passwordHashes = (password: string, salts: ReadonlyArray<string>) => {
  const algorithm = Kdf.pbkdf2({ hash: Digest.sha256, iterations: 100000 })
  return Effect.runPromise(
    Effect.gen(function* () {
      const kdf = yield* Kdf.Kdf
      return yield* Effect.forEach(salts, salt => {
        return kdf
          .derive(algorithm, encoder.encode(password), { salt: encoder.encode(salt), length: 32 })
          .pipe(Effect.map(Hex.encode))
      })
    }).pipe(Effect.provide(Kdf.layerWebCrypto)),
  )
}

const R = 'seed-residence'
const ADMIN = 'seed-user-admin'
const MANAGER = 'seed-user-manager'
const CLEANERS = ['seed-user-cleaner-1', 'seed-user-cleaner-2'] as const

const literal = (value: Value) => {
  if (value === null) return 'NULL'
  return typeof value === 'number' ? String(value) : `'${value.replaceAll("'", "''")}'`
}

const cleaningItemState = (done: boolean, flagged: boolean) => {
  if (!done) return 'todo'
  return flagged ? 'issue' : 'done'
}

const insert = (table: string, row: Record<string, Value>, idempotent: boolean) => {
  const columns = Object.keys(row).join(',')
  const values = Object.values(row).map(literal).join(',')
  if (idempotent && row.id !== undefined)
    return `INSERT OR IGNORE INTO ${table}(${columns}) SELECT ${values} WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE id=${literal(row.id)});`
  return `INSERT ${idempotent ? 'OR IGNORE ' : ''}INTO ${table}(${columns}) VALUES(${values});`
}

export type SeedOptions = {
  readonly idempotent?: boolean
}

const at = (day: string, time = '09:00') => appointmentInstant(`${day}T${time}`) ?? `${day}T08:00:00.000Z`

const FIRST_NAMES = [
  'Léa',
  'Hugo',
  'Chloé',
  'Lucas',
  'Manon',
  'Nathan',
  'Inès',
  'Théo',
  'Sarah',
  'Yanis',
  'Camille',
  'Louis',
  'Jade',
  'Adam',
  'Zoé',
  'Noah',
  'Lina',
  'Enzo',
  'Emma',
  'Rayan',
  'Alice',
  'Tom',
  'Anaïs',
  'Sacha',
  'Clara',
  'Mehdi',
]
const LAST_NAMES = [
  'Bernard',
  'Dubois',
  'Thomas',
  'Robert',
  'Richard',
  'Petit',
  'Durand',
  'Leroy',
  'Moreau',
  'Simon',
  'Laurent',
  'Lefebvre',
  'Michel',
  'Garcia',
  'David',
  'Bertrand',
  'Roux',
  'Vincent',
  'Fournier',
  'Morel',
  'Girard',
  'Andre',
  'Mercier',
  'Dupont',
  'Lambert',
  'Bonnet',
]

const nth = <A>(values: ReadonlyArray<A>, index: number): A => {
  const value = values[index % values.length]
  if (value === undefined) throw new Error('Liste de démonstration vide.')
  return value
}

const person = (index: number) => {
  return { first_name: nth(FIRST_NAMES, index), last_name: nth(LAST_NAMES, index * 7) }
}

const WorkSeed = Schema.Struct({
  title: Schema.String,
  description: Schema.String,
  state: Schema.String,
  priority: Schema.String,
  planned: Schema.NullOr(Schema.Tuple([Schema.String, Schema.String])),
  actual: Schema.NullOr(Schema.Tuple([Schema.String, Schema.NullOr(Schema.String)])),
  locations: Schema.Array(Schema.String),
  suppliers: Schema.Array(Schema.String),
})
type WorkSeed = typeof WorkSeed.Type

const Stay = Schema.Struct({
  id: Schema.String,
  lot: Schema.String,
  start: Schema.String,
  end: Schema.NullOr(Schema.String),
  started: Schema.Boolean,
  ended: Schema.Boolean,
})
type Stay = typeof Stay.Type

export const seedSql = async (today: string, options: SeedOptions = {}) => {
  const out: string[] = []
  const add = (table: string, row: Record<string, Value>) => {
    return out.push(insert(table, row, options.idempotent ?? false))
  }
  const created = at(addDays(today, -400), '10:00')
  let counter = 0
  const id = (prefix: string) => `seed-${prefix}-${String(++counter).padStart(4, '0')}`
  const history = (lotId: string | null, actor: string, action: string, after: unknown, day: string) => {
    return add('history', {
      id: id('history'),
      residence_id: R,
      lot_id: lotId,
      actor_id: actor,
      action,
      before_json: null,
      after_json: JSON.stringify(after),
      created_at: at(day, '10:00'),
    })
  }

  add('residences', { id: R, name: 'Résidence Les Tilleuls' })
  const hashes = await passwordHashes(
    SEED_PASSWORD,
    SEED_ACCOUNTS.map(account => `${account.id}-salt`),
  )
  for (const [index, account] of SEED_ACCOUNTS.entries()) {
    const salt = `${account.id}-salt`
    add('users', {
      id: account.id,
      residence_id: R,
      email: account.email,
      name: account.name,
      role: account.role,
      password_hash: nth(hashes, index),
      salt,
      created_at: created,
    })
  }

  const buildings = [
    { id: 'seed-building-a', name: 'Bâtiment A' },
    { id: 'seed-building-b', name: 'Bâtiment B' },
  ]
  for (const building of buildings) add('buildings', { ...building, residence_id: R })

  const types = ['Studio', 'Studio', 'T1', 'T1 bis', 'Studio', 'T2', 'Studio', 'T1']
  const lots = [
    ...[1, 2, 3].flatMap(floor => {
      return Array.from({ length: 8 }, (_, index) => {
        return {
          number: `A${floor}0${index + 1}`,
          floor: String(floor),
          type: nth(types, index),
          building: 'seed-building-a',
        }
      })
    }),
    ...Array.from({ length: 6 }, (_, index) => {
      return {
        number: `B0${index + 1}`,
        floor: 'RDC',
        type: index % 3 === 2 ? 'T2' : 'Studio',
        building: 'seed-building-b',
      }
    }),
  ].map(lot => ({ ...lot, id: `seed-lot-${lot.number.toLowerCase()}` }))
  for (const lot of lots) {
    add('lots', {
      id: lot.id,
      residence_id: R,
      number: lot.number,
      floor: lot.floor,
      type: lot.type,
      building_id: lot.building,
    })
    history(lot.id, ADMIN, 'Lot créé', { number: lot.number, floor: lot.floor, type: lot.type }, addDays(today, -400))
  }
  add('lots', {
    id: 'seed-lot-b07',
    residence_id: R,
    number: 'B07',
    floor: 'RDC',
    type: 'Local',
    building_id: 'seed-building-b',
  })
  out.push(`UPDATE lots SET archived=1 WHERE id='seed-lot-b07';`)

  const stays: Stay[] = []
  const addStay = (lot: string, index: number, start: string, end: string | null, started: boolean, ended: boolean) => {
    const stay = { id: id('stay'), lot, start, end, started, ended }
    stays.push(stay)
    add('stays', {
      id: stay.id,
      residence_id: R,
      lot_id: lot,
      ...person(index),
      planned_start: start,
      planned_end: end,
      actual_start: started ? start : null,
      actual_end: ended ? end : null,
    })
    history(
      lot,
      MANAGER,
      'Séjour créé',
      { ...person(index), planned_start: start, planned_end: end },
      addDays(start, -30),
    )
    return stay
  }
  const inspection = (stay: Stay, kind: 'entry' | 'exit', day: string, status: 'planned' | 'done', time = '10:00') => {
    return add('inspections', {
      id: id('inspection'),
      residence_id: R,
      stay_id: stay.id,
      kind,
      starts_at: at(day, time),
      duration: 45,
      status,
      completed_on: status === 'done' ? day : null,
      comment: status === 'done' && kind === 'exit' ? 'Logement rendu propre, RAS.' : '',
    })
  }

  const vacant = new Set(['seed-lot-a107', 'seed-lot-a305', 'seed-lot-b05'])
  const arriving = new Set(['seed-lot-a204', 'seed-lot-b06'])
  const withNotice = new Set(['seed-lot-a102', 'seed-lot-a206', 'seed-lot-a301', 'seed-lot-b02'])
  const withPast = new Set(['seed-lot-a101', 'seed-lot-a203', 'seed-lot-a302', 'seed-lot-b01', 'seed-lot-a204'])
  lots.forEach((lot, index) => {
    const yearStart = addDays(today, -60 - (index % 5) * 20)
    if (withPast.has(lot.id)) {
      const pastEnd = addDays(yearStart, -5)
      const past = addStay(lot.id, index + 40, addDays(yearStart, -320), pastEnd, true, true)
      inspection(past, 'entry', past.start, 'done')
      inspection(past, 'exit', pastEnd, 'done', '15:00')
    }
    if (vacant.has(lot.id)) return
    if (arriving.has(lot.id)) {
      const next = addStay(lot.id, index, addDays(today, 3 + (index % 4)), addDays(today, 300), false, false)
      inspection(next, 'entry', next.start, 'planned', '14:00')
      return
    }
    const stay = addStay(lot.id, index, yearStart, addDays(yearStart, 320), true, false)
    inspection(stay, 'entry', stay.start, 'done')
    if (!withNotice.has(lot.id)) return
    const departure = addDays(today, 6 + (index % 4) * 5)
    const received = addDays(today, -20 + (index % 3) * 6)
    add('notices', {
      id: id('notice'),
      residence_id: R,
      stay_id: stay.id,
      received_on: received,
      departure_on: departure,
      previous_end: stay.end,
      comment: index % 2 ? 'Fin de stage' : 'Départ pour un autre logement',
    })
    out.push(`UPDATE stays SET planned_end='${departure}' WHERE id='${stay.id}';`)
    history(lot.id, MANAGER, 'Préavis reçu', { received_on: received, departure_on: departure }, received)
    inspection(stay, 'exit', departure, 'planned', '11:00')
  })
  const cancelled = id('stay')
  add('stays', {
    id: cancelled,
    residence_id: R,
    lot_id: 'seed-lot-a107',
    first_name: 'Paul',
    last_name: 'Annulé',
    planned_start: addDays(today, 20),
    planned_end: addDays(today, 200),
    cancelled: 1,
  })

  const meters = [
    {
      id: 'seed-meter-water',
      name: 'Eau générale',
      location: 'Local technique A',
      reference: 'EAU-74521',
      kind: 'water',
      unit: 'm3',
      base: 1840,
      step: 95,
    },
    {
      id: 'seed-meter-power',
      name: 'Électricité communs',
      location: 'Tableau général A',
      reference: 'PDL 09875432112',
      kind: 'electricity',
      unit: 'kWh',
      base: 52310,
      step: 1450,
    },
    {
      id: 'seed-meter-gas',
      name: 'Gaz chaufferie',
      location: 'Chaufferie',
      reference: 'GRDF-332190',
      kind: 'gas',
      unit: 'kWh',
      base: 210400,
      step: 8200,
    },
  ]
  for (const meter of meters) {
    const { base, step, ...row } = meter
    add('meters', { ...row, residence_id: R })
    let value = base
    for (let month = 12; month >= 0; month--) {
      const day = shiftMonth(today.slice(0, 8) + '01', -month)
      if (day > today) continue
      value += Math.round(step * (0.75 + ((month * 37) % 50) / 100))
      add('meter_readings', {
        id: id('reading'),
        residence_id: R,
        meter_id: meter.id,
        observed_on: day,
        value,
        actor_id: MANAGER,
      })
    }
  }

  const categories = ['Entretien', 'Linge', 'Consommables', 'Technique'].map(name => {
    return {
      id: `seed-category-${name.toLowerCase()}`,
      name,
    }
  })
  for (const category of categories) add('stock_categories', { ...category, residence_id: R })
  const items = [
    { name: 'Produit multi-surfaces', category: 0, unit: 'flacon', threshold: 10, received: 40, used: 26 },
    { name: 'Désinfectant sanitaires', category: 0, unit: 'flacon', threshold: 8, received: 24, used: 19 },
    { name: 'Sacs poubelle 50 L', category: 0, unit: 'rouleau', threshold: 15, received: 60, used: 22 },
    { name: 'Microfibres', category: 0, unit: 'pièce', threshold: 20, received: 50, used: 12 },
    { name: 'Draps 1 personne', category: 1, unit: 'jeu', threshold: 12, received: 40, used: 8 },
    { name: 'Serviettes de bain', category: 1, unit: 'pièce', threshold: 20, received: 60, used: 45 },
    { name: 'Papier toilette', category: 2, unit: 'paquet', threshold: 10, received: 30, used: 24 },
    { name: 'Savon mains', category: 2, unit: 'recharge', threshold: 6, received: 18, used: 7 },
    { name: 'Ampoules LED E27', category: 3, unit: 'pièce', threshold: 10, received: 25, used: 18 },
    { name: 'Piles AA', category: 3, unit: 'paquet', threshold: 4, received: 10, used: 3 },
    { name: 'Joints silicone', category: 3, unit: 'cartouche', threshold: 3, received: 6, used: 4 },
  ]
  const stockIds: Record<string, { item: string; lastOut: string }> = {}
  for (const item of items) {
    const itemId = id('stock')
    const quantity = item.received - item.used
    add('stock_items', {
      id: itemId,
      residence_id: R,
      name: item.name,
      unit: item.unit,
      threshold: item.threshold,
      quantity,
    })
    add('stock_item_categories', { residence_id: R, item_id: itemId, category_id: nth(categories, item.category).id })
    const movement = (kind: string, delta: number, after: number, day: string, comment: string, actor: string) => {
      const movementId = id('movement')
      add('stock_movements', {
        id: movementId,
        residence_id: R,
        item_id: itemId,
        kind,
        delta,
        quantity_after: after,
        occurred_on: day,
        comment,
        actor_id: actor,
        created_at: at(day, '11:00'),
      })
      return movementId
    }
    movement('in', item.received, item.received, addDays(today, -45), 'Livraison fournisseur', MANAGER)
    const first = Math.ceil(item.used / 2)
    movement('out', -first, item.received - first, addDays(today, -20), 'Ménage', CLEANERS[0])
    const lastOut = movement('out', first - item.used, quantity, addDays(today, -4), 'Ménage', CLEANERS[1])
    stockIds[item.name] = { item: itemId, lastOut }
  }
  add('stock_views', { id: 'seed-view-menage', residence_id: R, name: 'Chariot ménage' })
  for (const category of [0, 1, 2])
    add('stock_view_categories', {
      residence_id: R,
      view_id: 'seed-view-menage',
      category_id: nth(categories, category).id,
    })

  const templates = [
    {
      id: 'seed-template-standard',
      name: 'Ménage standard',
      is_default: 1,
      default_type: null,
      items: [
        ['task', 'Aspirer et laver les sols'],
        ['task', 'Nettoyer la salle de bain'],
        ['task', 'Vider les poubelles'],
        ['check', 'Pas de dégât visible'],
        ['check', 'Équipements fonctionnels'],
      ],
    },
    {
      id: 'seed-template-depart',
      name: 'Remise en état départ',
      is_default: 0,
      default_type: 'departure',
      items: [
        ['task', 'Dégivrer et nettoyer le réfrigérateur'],
        ['task', 'Nettoyer plaques et hotte'],
        ['task', 'Laver les vitres'],
        ['task', 'Changer la literie'],
        ['check', 'Murs sans trace'],
        ['check', 'Clés et badge récupérés'],
      ],
    },
    {
      id: 'seed-template-communs',
      name: 'Parties communes',
      is_default: 0,
      default_type: 'commons',
      items: [
        ['task', 'Balayer et laver les sols'],
        ['task', 'Vider les poubelles'],
        ['check', 'Filtres des sèche-linge propres'],
        ['check', 'Éclairage fonctionnel'],
      ],
    },
  ] as const
  for (const template of templates) {
    add('cleaning_templates', {
      id: template.id,
      residence_id: R,
      name: template.name,
      is_default: template.is_default,
      default_type: template.default_type,
    })
    template.items.forEach(([kind, label], position) => {
      return add('cleaning_template_items', {
        id: id('template-item'),
        residence_id: R,
        template_id: template.id,
        kind,
        label,
        position,
      })
    })
  }
  for (const lot of withNotice)
    add('cleaning_lot_templates', { lot_id: lot, residence_id: R, template_id: 'seed-template-depart' })

  const priorities = ['normal', 'normal', 'high', 'normal', 'urgent', 'low'] as const
  const cleaningLots = lots.filter(lot => !vacant.has(lot.id))
  const doneTasks: { id: string; day: string }[] = []
  const issueItems: { id: string; lot: string; day: string }[] = []
  for (let offset = -7; offset <= 7; offset++) {
    const day = addDays(today, offset)
    const weekday = new Date(day).getUTCDay()
    if (weekday === 0 || weekday === 6) continue
    const daily = Array.from({ length: 4 }, (_, slot) => nth(cleaningLots, (offset + 7) * 4 + slot))
    daily.forEach((lot, slot) => {
      const template = withNotice.has(lot.id) ? templates[1] : templates[0]
      const taskId = id('cleaning')
      const agent = nth(CLEANERS, slot)
      const done = offset < 0 || (offset === 0 && slot === 0)
      const issue = done && slot === 1 && offset % 2 === 0
      add('cleaning_tasks', {
        id: taskId,
        residence_id: R,
        lot_id: lot.id,
        agent_id: agent,
        day,
        template_name: template.name,
        note: slot === 2 ? 'Clé à récupérer à l’accueil' : '',
        priority: nth(priorities, slot + offset + 7),
        position: offset >= 0 ? Math.floor(slot / 2) : null,
        created_by: MANAGER,
        created_at: at(addDays(day, -3), '08:00'),
      })
      template.items.forEach(([kind, label], position) => {
        const flagged = issue && kind === 'check' && position === template.items.length - 1
        const state = cleaningItemState(done, flagged)
        const itemId = id('cleaning-item')
        if (state === 'issue') issueItems.push({ id: itemId, lot: lot.id, day })
        add('cleaning_task_items', {
          id: itemId,
          residence_id: R,
          task_id: taskId,
          kind,
          label,
          position,
          state,
          note: state === 'issue' ? 'Robinet de la douche qui fuit' : '',
          updated_by: done ? agent : null,
          updated_at: done ? at(day, '11:30') : null,
        })
      })
      if (!done) {
        return
      }

      doneTasks.push({ id: taskId, day })
      out.push(
        `UPDATE cleaning_tasks SET status='done',report=${literal(issue ? 'Anomalie signalée' : '')},completed_at='${at(day, '12:00')}',completed_by='${agent}' WHERE id='${taskId}';`,
      )
    })
  }

  const sources = [
    { name: 'Laverie', description: 'Machines à laver et sèche-linge', vat_mode: 'ttc', vat_rate: 2000, base: 98000 },
    { name: 'Parking', description: 'Places de parking souterrain', vat_mode: 'ttc', vat_rate: 2000, base: 145000 },
    { name: 'Petit-déjeuner', description: 'Formule du matin', vat_mode: 'ttc', vat_rate: 1000, base: 62000 },
    { name: 'Location de salle', description: 'Salle commune', vat_mode: 'ht', vat_rate: null, base: 30000 },
  ] as const
  for (const source of sources) {
    const sourceId = id('revenue-source')
    add('revenue_sources', {
      id: sourceId,
      residence_id: R,
      name: source.name,
      description: source.description,
      vat_mode: source.vat_mode,
      vat_rate: source.vat_rate,
    })
    for (let month = 12; month >= 1; month--) {
      const period = shiftMonth(today.slice(0, 8) + '01', -month).slice(0, 7)
      const amount = Math.round(source.base * (0.7 + ((month * 53) % 60) / 100))
      const net =
        source.vat_rate === null
          ? amount
          : Math.floor((2 * amount * 10000 + 10000 + source.vat_rate) / (2 * (10000 + source.vat_rate)))
      add('revenue_entries', {
        id: id('revenue'),
        residence_id: R,
        source_id: sourceId,
        period,
        amount_cents: amount,
        vat_mode: source.vat_mode,
        vat_rate: source.vat_rate,
        net_cents: net,
        vat_cents: source.vat_rate === null ? null : amount - net,
        actor_id: MANAGER,
        updated_at: at(shiftMonth(period + '-01', 1), '09:00'),
      })
    }
  }

  const places = [
    {
      id: 'seed-place-hall-a',
      name: 'Hall A',
      building_id: 'seed-building-a',
      description: 'Entrée principale et boîtes aux lettres',
    },
    { id: 'seed-place-laverie', name: 'Laverie', building_id: 'seed-building-a', description: 'Sous-sol' },
    { id: 'seed-place-chaufferie', name: 'Chaufferie', building_id: 'seed-building-a', description: '' },
    { id: 'seed-place-poubelles', name: 'Local poubelles', building_id: 'seed-building-b', description: 'Accès cour' },
    { id: 'seed-place-parking', name: 'Parking', building_id: null, description: 'Niveau -1' },
  ]
  for (const place of places) add('places', { ...place, residence_id: R })

  const cleaningTask = (
    target: { lot?: string; place?: string },
    type: string,
    day: string,
    agent: string,
    template: (typeof templates)[number],
    done: boolean,
    note = '',
  ) => {
    const taskId = id('cleaning')
    add('cleaning_tasks', {
      id: taskId,
      residence_id: R,
      lot_id: target.lot ?? null,
      place_id: target.place ?? null,
      type,
      agent_id: agent,
      day,
      template_name: template.name,
      note,
      created_by: MANAGER,
      created_at: at(addDays(day, -2), '08:00'),
    })
    template.items.forEach(([kind, label], position) => {
      return add('cleaning_task_items', {
        id: id('cleaning-item'),
        residence_id: R,
        task_id: taskId,
        kind,
        label,
        position,
        state: done ? 'done' : 'todo',
        updated_by: done ? agent : null,
        updated_at: done ? at(day, '10:30') : null,
      })
    })
    if (done)
      out.push(
        `UPDATE cleaning_tasks SET status='done',completed_at='${at(day, '11:00')}',completed_by='${agent}' WHERE id='${taskId}';`,
      )
    return taskId
  }
  const [, departure, commons] = templates
  const lotState = (lot: string, cleanliness: string, since: string) => {
    return out.push(`UPDATE lots SET cleanliness='${cleanliness}',cleanliness_at='${since}' WHERE id='${lot}';`)
  }

  const departed = (lot: string, index: number, end: string) => {
    const stay = addStay(lot, index, addDays(end, -280), end, true, true)
    inspection(stay, 'entry', stay.start, 'done')
    inspection(stay, 'exit', end, 'done', '10:00')
  }
  departed('seed-lot-a305', 70, addDays(today, -3))
  lotState('seed-lot-a305', 'dirty', addDays(today, -3))

  departed('seed-lot-a107', 71, addDays(today, -2))
  lotState('seed-lot-a107', 'dirty', addDays(today, -2))
  const arrivalToday = addStay('seed-lot-a107', 72, today, addDays(today, 300), false, false)
  inspection(arrivalToday, 'entry', today, 'planned', '16:00')
  cleaningTask(
    { lot: 'seed-lot-a107' },
    'departure',
    today,
    CLEANERS[0],
    departure,
    false,
    'Arrivée à 16 h : à faire en premier.',
  )

  departed('seed-lot-b05', 73, addDays(today, -4))
  const prepared = cleaningTask({ lot: 'seed-lot-b05' }, 'departure', addDays(today, -1), CLEANERS[1], departure, true)
  out.push(
    `UPDATE cleaning_tasks SET review='approved',reviewed_at='${at(addDays(today, -1), '15:00')}',reviewed_by='${MANAGER}' WHERE id='${prepared}';`,
  )
  lotState('seed-lot-b05', 'inspected', at(addDays(today, -1), '15:00'))
  const arrivalTomorrow = addStay('seed-lot-b05', 74, addDays(today, 1), addDays(today, 300), false, false)
  inspection(arrivalTomorrow, 'entry', arrivalTomorrow.start, 'planned', '11:00')

  for (let offset = -7; offset <= 14; offset++) {
    const day = addDays(today, offset)
    const weekday = new Date(day).getUTCDay()
    if (weekday === 1 || weekday === 4)
      cleaningTask({ place: 'seed-place-laverie' }, 'commons', day, CLEANERS[1], commons, offset < 0)
    if (weekday === 5) cleaningTask({ place: 'seed-place-hall-a' }, 'commons', day, CLEANERS[0], commons, offset < 0)
  }

  const leak = issueItems[0]
  if (leak)
    add('issues', {
      id: id('issue'),
      residence_id: R,
      title: 'Robinet de la douche qui fuit',
      description: 'Constaté pendant le ménage.',
      reported_on: leak.day,
      lot_id: leak.lot,
      status: 'open',
      priority: 'high',
      created_by: MANAGER,
      created_at: at(leak.day, '14:00'),
      cleaning_item_id: leak.id,
    })
  const supplied = doneTasks.findLast(task => task.day <= addDays(today, -4)) ?? doneTasks[0]
  const paper = stockIds['Papier toilette']
  if (supplied && paper)
    out.push(`UPDATE stock_movements SET cleaning_task_id='${supplied.id}' WHERE id='${paper.lastOut}';`)
  const suppliers = [
    {
      id: 'seed-supplier-plomberie',
      name: 'Plomberie Dumas',
      trades: 'Plomberie, chauffage',
      contact: 'Éric Dumas',
      phone: '04 72 00 00 01',
      email: 'contact@plomberie-dumas.test',
    },
    {
      id: 'seed-supplier-elec',
      name: 'Élec Services',
      trades: 'Électricité',
      contact: 'Nadia Benali',
      phone: '04 72 00 00 02',
      email: 'atelier@elec-services.test',
    },
    {
      id: 'seed-supplier-ascenseur',
      name: 'Ascenseurs Rhône',
      trades: 'Ascenseur',
      contact: 'Service client',
      phone: '04 72 00 00 03',
      email: 'sav@ascenseurs-rhone.test',
    },
  ]
  for (const supplier of suppliers) add('suppliers', { ...supplier, residence_id: R })

  const work = (row: WorkSeed) => {
    const workId = id('work')
    add('works', {
      id: workId,
      residence_id: R,
      title: row.title,
      description: row.description,
      state: row.state,
      priority: row.priority,
      planned_start: row.planned?.[0] ?? null,
      planned_end: row.planned?.[1] ?? null,
      actual_start: row.actual?.[0] ?? null,
      actual_end: row.actual?.[1] ?? null,
      created_by: MANAGER,
      created_at: at(addDays(today, -30), '09:30'),
    })
    for (const location of row.locations) {
      const [kind, ref] = location.split(':')
      add('work_locations', {
        id: id('work-location'),
        residence_id: R,
        work_id: workId,
        lot_id: kind === 'lot' ? (ref ?? null) : null,
        place_id: kind === 'place' ? (ref ?? null) : null,
      })
    }
    for (const supplier of row.suppliers)
      add('work_suppliers', { residence_id: R, work_id: workId, supplier_id: supplier })
    return workId
  }
  const boiler = work({
    title: 'Remplacement du circulateur de chauffage',
    description: 'Bruit anormal et pression instable sur le circuit secondaire.',
    state: 'in_progress',
    priority: 'high',
    planned: [addDays(today, -5), addDays(today, 5)],
    actual: [addDays(today, -4), null],
    locations: ['place:seed-place-chaufferie'],
    suppliers: ['seed-supplier-plomberie'],
  })
  const lighting = work({
    title: 'Passage en LED des couloirs du bâtiment A',
    description: 'Remplacement des hublots des paliers.',
    state: 'open',
    priority: 'normal',
    planned: [addDays(today, 12), addDays(today, 16)],
    actual: null,
    locations: ['place:seed-place-hall-a'],
    suppliers: ['seed-supplier-elec'],
  })
  const shower = work({
    title: 'Reprise du joint de douche',
    description: 'Infiltration constatée lors du ménage.',
    state: 'done',
    priority: 'normal',
    planned: [addDays(today, -15), addDays(today, -14)],
    actual: [addDays(today, -15), addDays(today, -14)],
    locations: ['lot:seed-lot-a203'],
    suppliers: ['seed-supplier-plomberie'],
  })
  const note = (workId: string, kind: string, body: string, day: string) => {
    return add('work_notes', {
      id: id('work-note'),
      residence_id: R,
      work_id: workId,
      kind,
      body,
      actor_id: MANAGER,
      created_at: at(day, '16:00'),
    })
  }
  note(boiler, 'status', 'Travaux démarrés', addDays(today, -4))
  note(boiler, 'problem', 'Pièce en commande, livraison sous 5 jours.', addDays(today, -3))
  note(shower, 'status', 'Travaux terminés', addDays(today, -14))
  const intervention = (workId: string, supplier: string, day: string, time: string, status: string, report = '') => {
    return add('interventions', {
      id: id('intervention'),
      residence_id: R,
      work_id: workId,
      supplier_id: supplier,
      starts_at: at(day, time),
      duration: 120,
      status,
      report,
      created_by: MANAGER,
      created_at: at(addDays(today, -20), '09:00'),
    })
  }
  intervention(
    boiler,
    'seed-supplier-plomberie',
    addDays(today, -4),
    '08:30',
    'done',
    'Diagnostic effectué, circulateur HS.',
  )
  intervention(boiler, 'seed-supplier-plomberie', addDays(today, 2), '09:00', 'planned')
  intervention(lighting, 'seed-supplier-elec', addDays(today, 12), '08:00', 'planned')
  intervention(shower, 'seed-supplier-plomberie', addDays(today, -15), '14:00', 'done', 'Joint refait, séchage 24 h.')

  const issues = [
    {
      title: 'Fuite sous l’évier',
      lot: 'seed-lot-a105',
      place: null,
      priority: 'urgent',
      status: 'open',
      work: null,
      days: -1,
    },
    {
      title: 'Porte du hall qui ferme mal',
      lot: null,
      place: 'seed-place-hall-a',
      priority: 'high',
      status: 'open',
      work: null,
      days: -3,
    },
    {
      title: 'Radiateur froid',
      lot: 'seed-lot-a302',
      place: null,
      priority: 'high',
      status: 'open',
      work: boiler,
      days: -6,
    },
    {
      title: 'Sèche-linge n°2 en panne',
      lot: null,
      place: 'seed-place-laverie',
      priority: 'normal',
      status: 'open',
      work: null,
      days: -8,
    },
    {
      title: 'Ampoule grillée au palier',
      lot: null,
      place: 'seed-place-hall-a',
      priority: 'low',
      status: 'open',
      work: lighting,
      days: -10,
    },
    {
      title: 'Joint de douche noirci',
      lot: 'seed-lot-a203',
      place: null,
      priority: 'normal',
      status: 'resolved',
      work: shower,
      days: -18,
    },
    {
      title: 'Bruit de voisinage',
      lot: 'seed-lot-b03',
      place: null,
      priority: 'low',
      status: 'dismissed',
      work: null,
      days: -25,
    },
  ]
  for (const issue of issues)
    add('issues', {
      id: id('issue'),
      residence_id: R,
      title: issue.title,
      description: '',
      reported_on: addDays(today, issue.days),
      lot_id: issue.lot,
      place_id: issue.place,
      status: issue.status,
      priority: issue.priority,
      work_id: issue.work,
      created_by: issue.days % 2 ? MANAGER : CLEANERS[0],
      created_at: at(addDays(today, issue.days), '10:30'),
    })

  const points = [
    { zone: 'Hall', label: 'Éclairage fonctionnel', location: 'place:seed-place-hall-a' },
    { zone: 'Hall', label: 'Porte d’entrée verrouillée', location: 'place:seed-place-hall-a' },
    { zone: 'Sous-sol', label: 'Laverie propre et machines en service', location: 'place:seed-place-laverie' },
    { zone: 'Sous-sol', label: 'Pression chaudière entre 1 et 2 bars', location: 'place:seed-place-chaufferie' },
    { zone: 'Sécurité', label: 'Extincteurs en place', location: null },
  ]
  const lastWeek = addDays(today, -7)
  add('visit_templates', {
    id: 'seed-visit-template',
    residence_id: R,
    building_id: 'seed-building-a',
    name: 'Ronde hebdomadaire',
    frequency: 'weekly',
    first_due: lastWeek,
    points_json: JSON.stringify(points),
  })
  const visit = (scheduled: string, done: boolean) => {
    const visitId = id('visit')
    add('technical_visits', {
      id: visitId,
      residence_id: R,
      template_id: 'seed-visit-template',
      building_id: 'seed-building-a',
      name: 'Ronde hebdomadaire',
      frequency: 'weekly',
      scheduled_on: scheduled,
      created_by: MANAGER,
      created_at: at(addDays(scheduled, -7), '09:00'),
    })
    points.forEach((point, position) => {
      const finding = position === 3 ? 'issue' : 'ok'
      const state = done ? finding : 'pending'
      add('visit_points', {
        id: id('visit-point'),
        residence_id: R,
        visit_id: visitId,
        position,
        zone: point.zone,
        label: point.label,
        location: point.location,
        state,
        note: state === 'issue' ? 'Pression à 0,8 bar' : '',
        actor_id: done ? MANAGER : null,
        checked_at: done ? at(scheduled, '10:00') : null,
      })
    })
    if (done)
      out.push(
        `UPDATE technical_visits SET status='done',completed_on='${scheduled}',completed_by='${MANAGER}',report='Pression chaudière basse, signalée.' WHERE id='${visitId}' AND status='planned';`,
      )
  }
  visit(lastWeek, true)
  visit(today, false)

  add('feedback', {
    id: id('feedback'),
    residence_id: R,
    kind: 'idea',
    message: 'Pouvoir imprimer le planning ménage de la semaine.',
    author_id: CLEANERS[0],
    created_at: at(addDays(today, -6)),
  })
  add('feedback', {
    id: id('feedback'),
    residence_id: R,
    kind: 'feature',
    message: 'Recevoir un rappel la veille des états des lieux.',
    author_id: MANAGER,
    created_at: at(addDays(today, -2)),
  })

  return out.join('\n') + '\n'
}
