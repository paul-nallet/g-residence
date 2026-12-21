import { Schema } from 'effect'
import { Component } from 'effect/ui'
import type { Html } from 'effect/ui/html'

import { Text } from '../components/Text.ts'
import { Me } from '../../src/domain/accounts.ts'

const page = Component.lazy

const Calendar = page('Calendar', () => import('../features/calendar/Calendar.ts').then(module => module.Calendar))
const CleaningMyDay = page('CleaningMyDay', () => {
  return import('../features/cleaning/MyDay.ts').then(module => module.CleaningMyDay)
})
const CleaningPlanning = page('CleaningPlanning', () => {
  return import('../features/cleaning/Planning.ts').then(module => module.CleaningPlanning)
})
const CleaningTaskDetail = page('CleaningTaskDetail', () => {
  return import('../features/cleaning/Task.ts').then(module => module.CleaningTaskDetail)
})
const CleaningTemplateDetail = page('CleaningTemplateDetail', () => {
  return import('../features/cleaning/Templates.ts').then(module => module.CleaningTemplateDetail)
})
const CleaningTemplates = page('CleaningTemplates', () => {
  return import('../features/cleaning/Templates.ts').then(module => module.CleaningTemplates)
})
const Ideas = page('Ideas', () => import('../features/ideas/Ideas.ts').then(module => module.Ideas))
const LotDetail = page('LotDetail', () => import('../features/lots/LotDetail.ts').then(module => module.LotDetail))
const Lots = page('Lots', () => import('../features/lots/Lots.ts').then(module => module.Lots))
const MeterDetail = page('MeterDetail', () => {
  return import('../features/meters/MeterDetail.ts').then(module => module.MeterDetail)
})
const Meters = page('Meters', () => import('../features/meters/Meters.ts').then(module => module.Meters))
const Overview = page('Overview', () => import('../features/overview/Overview.ts').then(module => module.Overview))
const Reports = page('Reports', () => import('../features/reports/Reports.ts').then(module => module.Reports))
const Revenue = page('Revenue', () => import('../features/revenue/Revenue.ts').then(module => module.Revenue))
const RevenueSourceDetail = page('RevenueSourceDetail', () => {
  return import('../features/revenue/SourceDetail.ts').then(module => module.RevenueSourceDetail)
})
const RevenueYear = page('RevenueYear', () => {
  return import('../features/revenue/YearRecap.ts').then(module => module.RevenueYearRecap)
})
const Stock = page('Stock', () => import('../features/stock/Stock.ts').then(module => module.Stock))
const StockDetail = page('StockDetail', () => {
  return import('../features/stock/StockDetail.ts').then(module => module.StockItemDetail)
})
const Team = page('Team', () => import('../features/team/Team.ts').then(module => module.Team))
const NewVisitTemplate = page('NewVisitTemplate', () => {
  return import('../features/visits/TemplateEditor.ts').then(module => module.NewVisitTemplate)
})
const EditVisitTemplate = page('EditVisitTemplate', () => {
  return import('../features/visits/TemplateEditor.ts').then(module => module.EditVisitTemplate)
})
const VisitTemplates = page('VisitTemplates', () => {
  return import('../features/visits/Templates.ts').then(module => module.VisitTemplates)
})
const TechnicalVisits = page('TechnicalVisits', () => {
  return import('../features/visits/Visits.ts').then(module => module.TechnicalVisits)
})
const TechnicalVisit = page('TechnicalVisit', () => {
  return import('../features/visits/VisitDetail.ts').then(module => module.TechnicalVisit)
})
const TechnicalIssues = page('TechnicalIssues', () => {
  return import('../features/technical/Issues.ts').then(module => module.Issues)
})
const TechnicalPlaces = page('TechnicalPlaces', () => {
  return import('../features/technical/Places.ts').then(module => module.Places)
})
const TechnicalSupplier = page('TechnicalSupplier', () => {
  return import('../features/technical/Suppliers.ts').then(module => module.SupplierDetail)
})
const TechnicalSuppliers = page('TechnicalSuppliers', () => {
  return import('../features/technical/Suppliers.ts').then(module => module.Suppliers)
})
const TechnicalWork = page('TechnicalWork', () => {
  return import('../features/technical/WorkDetail.ts').then(module => module.WorkDetail)
})
const TechnicalWorks = page('TechnicalWorks', () => {
  return import('../features/technical/Works.ts').then(module => module.Works)
})

export const RouteInput = Schema.Struct({
  section: Schema.String,
  id: Schema.UndefinedOr(Schema.String),
  sub: Schema.UndefinedOr(Schema.String),
  query: Schema.String,
  me: Me,
  today: Schema.String,
  origin: Schema.String,
})
export type RouteInput = typeof RouteInput.Type

const loading = <M>(h: Html.H<M>) => {
  return () => h.p.attr('role', 'status').children(Text(h, { tone: 'muted' }).children('Chargement…'))
}

const cleaning = <M>(h: Html.H<M>, key: string, { id, sub, me, query, today }: RouteInput) => {
  const fallback = loading(h)
  if (id === 'fiches' && sub) return CleaningTemplateDetail(h, { key, props: { id: sub }, fallback })
  if (id === 'fiches') return CleaningTemplates(h, { key, props: {}, fallback })
  if (id) return CleaningTaskDetail(h, { key, props: { id, me, today }, fallback })
  if (me.role === 'cleaner') return CleaningMyDay(h, { key, props: { me, query, today }, fallback })
  return CleaningPlanning(h, { key, props: { query, today }, fallback })
}

const revenue = <M>(h: Html.H<M>, key: string, { id, query, today }: RouteInput) => {
  const fallback = loading(h)
  if (id === 'annee') return RevenueYear(h, { key, props: { today }, fallback })
  if (id) return RevenueSourceDetail(h, { key, props: { id, today }, fallback })
  return Revenue(h, { key, props: { query, today }, fallback })
}

const visits = <M>(h: Html.H<M>, key: string, { id, sub, query, today }: RouteInput) => {
  const fallback = loading(h)
  if (id === 'templates' && sub === 'new') return NewVisitTemplate(h, { key, props: { today }, fallback })
  if (id === 'templates' && sub) return EditVisitTemplate(h, { key, props: { id: sub, today }, fallback })
  if (id === 'templates') return VisitTemplates(h, { key, props: { query, today }, fallback })
  if (id) return TechnicalVisit(h, { key, props: { id, today }, fallback })
  return TechnicalVisits(h, { key, props: { query, today }, fallback })
}

const technical = <M>(h: Html.H<M>, key: string, { id, sub, query, today }: RouteInput) => {
  const fallback = loading(h)
  if (id === 'travaux' && sub) return TechnicalWork(h, { key, props: { id: sub, today }, fallback })
  if (id === 'signalements') return TechnicalIssues(h, { key, props: { query, today }, fallback })
  if (id === 'fournisseurs' && sub) return TechnicalSupplier(h, { key, props: { id: sub }, fallback })
  if (id === 'fournisseurs') return TechnicalSuppliers(h, { key, props: {}, fallback })
  if (id === 'lieux') return TechnicalPlaces(h, { key, props: {}, fallback })
  return TechnicalWorks(h, { key, props: { query, today }, fallback })
}

export const routeContent = <M>(h: Html.H<M>, route: RouteInput) => {
  const { section, id, me, query, today, origin } = route
  const key = [section, id, route.sub].filter(Boolean).join('/') + (query ? '?' + query : '')
  const fallback = loading(h)
  switch (section) {
    case 'lots':
      return id
        ? LotDetail(h, { key, props: { id, me, query, today }, fallback })
        : Lots(h, { key, props: { me, query, today }, fallback })
    case 'calendar':
      return Calendar(h, { key, props: { query, today }, fallback })
    case 'cleaning':
      return cleaning(h, key, route)
    case 'meters':
      return id
        ? MeterDetail(h, { key, props: { id, today }, fallback })
        : Meters(h, { key, props: { query, today }, fallback })
    case 'stock':
      return id
        ? StockDetail(h, { key, props: { id, today, query }, fallback })
        : Stock(h, { key, props: { query, today, canManage: me.role !== 'cleaner' }, fallback })
    case 'services':
      return revenue(h, key, route)
    case 'visits':
      return visits(h, key, route)
    case 'technical':
      return technical(h, key, route)
    case 'reports':
      return Reports(h, { key, props: { query, today }, fallback })
    case 'team':
      return Team(h, { key, props: { me, origin }, fallback })
    case 'ideas':
      return Ideas(h, { key, props: { me }, fallback })
    default:
      return Overview(h, { key, props: { me, today, query }, fallback })
  }
}
