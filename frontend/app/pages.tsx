import { Text } from '@astryxdesign/core/Text'
import { lazy, type ComponentType } from 'react'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'

import { effectPage } from '../effect/EffectPage.tsx'

const page = <M, K extends keyof M>(load: () => Promise<M>, name: K) => {
  return lazy(async () => ({ default: (await load())[name] as ComponentType<any> })) as M[K]
}

const cleaning = () => import('../features/Cleaning.tsx')

export const Auth = effectPage(() => import('../features/auth/Auth.ts').then(module => module.Auth))
export const Calendar = effectPage(() => import('../features/calendar/Calendar.ts').then(module => module.Calendar))
export const Cleaning = page(cleaning, 'Cleaning')
export const CleaningTaskDetail = effectPage(() => {
  return import('../features/cleaning/Task.ts').then(module => module.CleaningTaskDetail)
})
export const CleaningTemplateDetail = effectPage(() => {
  return import('../features/cleaning/Templates.ts').then(module => module.CleaningTemplateDetail)
})
export const CleaningTemplates = effectPage(() => {
  return import('../features/cleaning/Templates.ts').then(module => module.CleaningTemplates)
})
export const Ideas = effectPage(() => import('../features/ideas/Ideas.ts').then(module => module.Ideas))
export const LotDetail = effectPage(() => import('../features/lots/LotDetail.ts').then(module => module.LotDetail))
export const Lots = effectPage(() => import('../features/lots/Lots.ts').then(module => module.Lots))
export const MeterDetail = effectPage(() => {
  return import('../features/meters/MeterDetail.ts').then(module => module.MeterDetail)
})
export const Meters = effectPage(() => import('../features/meters/Meters.ts').then(module => module.Meters))
export const Overview = effectPage(() => import('../features/overview/Overview.ts').then(module => module.Overview))
export const Reports = effectPage(() => import('../features/reports/Reports.ts').then(module => module.Reports))
export const Revenue = effectPage(() => import('../features/revenue/Revenue.ts').then(module => module.Revenue))
export const RevenueSourceDetail = effectPage(() => {
  return import('../features/revenue/SourceDetail.ts').then(module => module.RevenueSourceDetail)
})
export const RevenueYear = effectPage(() => {
  return import('../features/revenue/YearRecap.ts').then(module => module.RevenueYearRecap)
})
export const Stock = effectPage(() => import('../features/stock/Stock.ts').then(module => module.Stock))
export const StockDetail = effectPage(() => {
  return import('../features/stock/StockDetail.ts').then(module => module.StockItemDetail)
})
export const Studio = effectPage(() => import('../features/studio/Studio.ts').then(module => module.Studio))
export const Team = effectPage(() => import('../features/team/Team.ts').then(module => module.Team))
export const NewVisitTemplate = effectPage(() => {
  return import('../features/visits/TemplateEditor.ts').then(module => module.NewVisitTemplate)
})
export const EditVisitTemplate = effectPage(() => {
  return import('../features/visits/TemplateEditor.ts').then(module => module.EditVisitTemplate)
})
export const VisitTemplates = effectPage(() => {
  return import('../features/visits/Templates.ts').then(module => module.VisitTemplates)
})
export const TechnicalVisits = effectPage(() => {
  return import('../features/visits/Visits.ts').then(module => module.TechnicalVisits)
})
export const TechnicalVisit = effectPage(() => {
  return import('../features/visits/VisitDetail.ts').then(module => module.TechnicalVisit)
})
export const TechnicalIssues = effectPage(() => import('../features/technical/Issues.ts').then(module => module.Issues))
export const TechnicalPlaces = effectPage(() => import('../features/technical/Places.ts').then(module => module.Places))
export const TechnicalSupplier = effectPage(() => {
  return import('../features/technical/Suppliers.ts').then(module => module.SupplierDetail)
})
export const TechnicalSuppliers = effectPage(() => {
  return import('../features/technical/Suppliers.ts').then(module => module.Suppliers)
})
export const TechnicalWork = effectPage(() => {
  return import('../features/technical/WorkDetail.ts').then(module => module.WorkDetail)
})
export const TechnicalWorks = effectPage(() => import('../features/technical/Works.ts').then(module => module.Works))

export function PageLoading() {
  return (
    <Layout
      height="fill"
      padding={4}
      content={
        <LayoutContent>
          <Text as="p" role="status">
            Chargement…
          </Text>
        </LayoutContent>
      }
    />
  )
}
