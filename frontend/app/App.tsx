import { Icon } from '@astryxdesign/core/Icon'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { TopNav } from '@astryxdesign/core/TopNav'
import { Heading } from '@astryxdesign/core/Heading'
import { AppShell } from '@astryxdesign/core/AppShell'
import { MoreMenu } from '@astryxdesign/core/MoreMenu'
import { Breadcrumbs, BreadcrumbItem } from '@astryxdesign/core/Breadcrumbs'
import { Layout, LayoutContent, LayoutHeader, LayoutPanel } from '@astryxdesign/core/Layout'
import { ArrowLeft, PanelLeftClose, PanelLeftOpen, Sparkles, UserRound } from 'lucide-react'
import { Suspense, type ReactNode, useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { SideNav, SideNavCollapseButton, SideNavHeading, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav'

import { useCrumb } from './crumb.ts'
import { PageLayout } from './PageLayout.tsx'
import { useMobile } from '../lib/useMobile.ts'
import { today } from '../../src/domain/rules.ts'
import { call, SESSION_EXPIRED } from '../lib/api.ts'
import { useMutation, useQuery } from '../lib/data.ts'
import { CommandBar } from '../command/CommandBar.tsx'
import type { Me } from '../../src/domain/accounts.ts'
import { install, useInstallPrompt } from '../lib/install.ts'
import { SIGNED_IN, STUDIO_CLOSE } from '../effect/browser.ts'
import { forgetSession, loadSession } from '../lib/session.ts'
import { navGroups, sectionPages, sections } from './sections.ts'
import { ThemeSelector, type ThemeMode } from './ThemeSelector.tsx'
import { Feedback, Loading, roleLabels } from '../features/status.tsx'
import {
  Auth,
  Calendar,
  CleaningMyDay,
  CleaningPlanning,
  CleaningTaskDetail,
  CleaningTemplateDetail,
  CleaningTemplates,
  Ideas,
  LotDetail,
  Lots,
  MeterDetail,
  Meters,
  Overview,
  PageLoading,
  Reports,
  Revenue,
  RevenueSourceDetail,
  RevenueYear,
  Stock,
  StockDetail,
  Studio,
  Team,
  VisitTemplates,
  NewVisitTemplate,
  EditVisitTemplate,
  TechnicalVisits,
  TechnicalVisit,
  TechnicalIssues,
  TechnicalPlaces,
  TechnicalSupplier,
  TechnicalSuppliers,
  TechnicalWork,
  TechnicalWorks,
} from './pages.tsx'

const subscribe = (notify: () => void) => {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}
const snapshot = () => window.location.hash.slice(1) || 'overview'

interface Route {
  section: string
  id: string | undefined
  sub: string | undefined
  query: string
  me: Me
}

function cleaningContent({ id, sub, me, query }: Route) {
  if (id === 'fiches') return sub ? <CleaningTemplateDetail key={sub} id={sub} /> : <CleaningTemplates />
  if (id) return <CleaningTaskDetail key={id} id={id} me={me} today={today()} />
  return me.role === 'cleaner' ? (
    <CleaningMyDay me={me} query={query} today={today()} />
  ) : (
    <CleaningPlanning query={query} today={today()} />
  )
}

function revenueContent({ id, query }: Route) {
  if (id === 'annee') return <RevenueYear today={today()} />
  return id ? <RevenueSourceDetail id={id} today={today()} /> : <Revenue query={query} today={today()} />
}

function visitsContent({ id, sub, query }: Route) {
  if (id === 'templates' && sub === 'new') return <NewVisitTemplate today={today()} />
  if (id === 'templates' && sub) return <EditVisitTemplate key={sub} id={sub} today={today()} />
  if (id === 'templates') return <VisitTemplates query={query} today={today()} />
  return id ? <TechnicalVisit key={id} id={id} today={today()} /> : <TechnicalVisits query={query} today={today()} />
}

function technicalContent({ id, sub, query }: Route) {
  if (id === 'travaux' && sub) return <TechnicalWork key={sub} id={sub} today={today()} />
  if (id === 'signalements') return <TechnicalIssues key={query} query={query} today={today()} />
  if (id === 'fournisseurs') return sub ? <TechnicalSupplier key={sub} id={sub} /> : <TechnicalSuppliers />
  if (id === 'lieux') return <TechnicalPlaces />
  return <TechnicalWorks query={query} today={today()} />
}

const routes: Record<string, (route: Route) => ReactNode> = {
  lots: ({ id, me, query }) => {
    return id ? (
      <LotDetail id={id} me={me} query={query} today={today()} />
    ) : (
      <Lots me={me} query={query} today={today()} />
    )
  },
  calendar: ({ query }) => <Calendar query={query} today={today()} />,
  cleaning: cleaningContent,
  meters: ({ id, query }) => {
    return id ? <MeterDetail id={id} today={today()} /> : <Meters query={query} today={today()} />
  },
  stock: ({ id, query }) => {
    return id ? <StockDetail id={id} today={today()} /> : <Stock query={query} today={today()} />
  },
  services: revenueContent,
  visits: visitsContent,
  technical: technicalContent,
  reports: ({ query }) => <Reports query={query} today={today()} />,
  team: ({ me }) => <Team me={me} origin={window.location.origin} />,
  ideas: ({ me }) => <Ideas me={me} />,
}

function routeContent(route: Route) {
  return routes[route.section]?.(route) ?? <Overview me={route.me} today={today()} query={route.query} />
}

interface AppProps {
  themeMode: ThemeMode
  onThemeChange: (mode: ThemeMode) => void
}

export function App({ themeMode, onThemeChange }: AppProps) {
  const route = useSyncExternalStore(subscribe, snapshot, () => 'overview'),
    load = useCallback(() => loadSession(), []),
    auth = useQuery('auth', load),
    mutation = useMutation(),
    [isNavCollapsed, setIsNavCollapsed] = useState(false),
    [isStudioOpen, setIsStudioOpen] = useState(false),
    crumb = useCrumb(),
    mobile = useMobile(),
    installPrompt = useInstallPrompt()
  const { refresh: refreshAuth } = auth
  useEffect(() => {
    const expired = () => void refreshAuth()
    window.addEventListener(SESSION_EXPIRED, expired)
    return () => window.removeEventListener(SESSION_EXPIRED, expired)
  }, [refreshAuth])
  useEffect(() => {
    const signedIn = () => {
      if (new URL(window.location.href).searchParams.has('invite')) {
        window.history.replaceState(null, '', window.location.pathname + '#overview')
      }
      void refreshAuth()
    }
    window.addEventListener(SIGNED_IN, signedIn)
    return () => window.removeEventListener(SIGNED_IN, signedIn)
  }, [refreshAuth])
  useEffect(() => {
    const close = () => setIsStudioOpen(false)
    window.addEventListener(STUDIO_CLOSE, close)
    return () => window.removeEventListener(STUDIO_CLOSE, close)
  }, [])
  if (!auth.data)
    return (
      <Layout
        content={
          <LayoutContent padding={6}>
            <Loading error={auth.error} retry={() => void auth.refresh()} />
          </LayoutContent>
        }
      />
    )
  const invite = new URL(window.location.href).searchParams.get('invite') ?? ''
  if (!auth.data.me || invite)
    return (
      <Suspense fallback={<PageLoading />}>
        <Auth setup={auth.data.setupRequired} allowed={auth.data.setupAllowed} invite={invite} />
      </Suspense>
    )
  const me = auth.data.me,
    [path = '', query = ''] = route.split('?'),
    [destination, id, sub] = path.split('/'),
    section = sections.find(item => item.id === destination) ?? sections[0]
  const visible = sections.filter(item => {
    return me.role === 'cleaner'
      ? ['overview', 'lots', 'calendar', 'cleaning', 'ideas'].includes(item.id)
      : item.id !== 'team' || me.role === 'admin'
  })
  const allowed =
    visible.some(item => item.id === section.id) &&
    !(section.id === 'cleaning' && id === 'fiches' && me.role === 'cleaner')
  const content = allowed ? (
    routeContent({ section: section.id, id, sub, query, me })
  ) : (
    <PageLayout header={<Heading level={1}>Accès réservé</Heading>}>
      <Text>Cette rubrique n’est pas accessible avec votre rôle.</Text>
      <Button label="Revenir à l’accueil" href="#overview" />
    </PageLayout>
  )
  return (
    <AppShell
      variant="section"
      contentPadding={0}
      banner={mutation.error ? <Feedback error={mutation.error} /> : undefined}
      mobileNav={{ breakpoint: 'md' }}
      sideNav={
        <SideNav
          aria-label="Navigation de la résidence"
          collapsible={{ isCollapsed: isNavCollapsed, onCollapsedChange: setIsNavCollapsed, hasButton: false }}
          header={<SideNavHeading heading="GResidence" subheading={me.residenceName} headingHref="#overview" />}
          resizable={{ defaultWidth: 240, minWidth: 200, maxWidth: 320 }}
          footer={
            <SideNavSection title="Retours" isHeaderHidden>
              {visible
                .filter(item => item.group === 'feedback')
                .map(item => {
                  return (
                    <SideNavItem
                      key={item.id}
                      label={item.label}
                      icon={item.icon}
                      href={'#' + item.id}
                      isSelected={item.id === section.id}
                    />
                  )
                })}
            </SideNavSection>
          }
          footerIcons={
            <SideNavCollapseButton>
              <Icon icon={isNavCollapsed ? PanelLeftOpen : PanelLeftClose} />
            </SideNavCollapseButton>
          }
        >
          {navGroups.map(group => {
            const items = visible.filter(item => item.group === group.id)
            return items.length ? (
              <SideNavSection key={group.id} title={group.title} isHeaderHidden={group.isHeaderHidden}>
                {items.map(item => {
                  const pages = (sectionPages[item.id] ?? []).filter(page => !page.managerOnly || me.role !== 'cleaner')
                  return pages.length > 1 ? (
                    <SideNavItem key={item.id} label={item.label} icon={item.icon}>
                      {pages.map(page => {
                        return (
                          <SideNavItem
                            key={page.id}
                            label={page.label}
                            href={'#' + item.id + (page.id ? '/' + page.id : '')}
                            isSelected={
                              item.id === section.id &&
                              (page.id ? id === page.id : !pages.some(other => other.id && other.id === id))
                            }
                          />
                        )
                      })}
                    </SideNavItem>
                  ) : (
                    <SideNavItem
                      key={item.id}
                      label={item.label}
                      icon={item.icon}
                      href={'#' + item.id}
                      isSelected={item.id === section.id}
                    />
                  )
                })}
              </SideNavSection>
            ) : null
          })}
        </SideNav>
      }
    >
      <Layout
        height="fill"
        padding={0}
        header={
          <LayoutHeader padding={0} hasDivider>
            <TopNav
              label="Barre supérieure de la résidence"
              startContent={
                <>
                  <Button
                    label="Retour"
                    variant="ghost"
                    isIconOnly
                    icon={<Icon icon={ArrowLeft} />}
                    onClick={() => history.back()}
                  />
                  <Breadcrumbs label="Rubrique actuelle" variant="supporting">
                    {!mobile && <BreadcrumbItem href="#overview">{me.residenceName}</BreadcrumbItem>}
                    {(id || query) && crumb ? (
                      <>
                        {!mobile && <BreadcrumbItem href={'#' + section.id}>{section.label}</BreadcrumbItem>}
                        <BreadcrumbItem isCurrent>{crumb}</BreadcrumbItem>
                      </>
                    ) : (
                      <BreadcrumbItem isCurrent>{section.label}</BreadcrumbItem>
                    )}
                  </Breadcrumbs>
                </>
              }
              endContent={
                <>
                  {!mobile && (
                    <>
                      <Button
                        label={isStudioOpen ? 'Fermer AI Studio' : 'Ouvrir AI Studio'}
                        variant={isStudioOpen ? 'secondary' : 'ghost'}
                        isIconOnly
                        icon={<Icon icon={Sparkles} />}
                        onClick={() => setIsStudioOpen(open => !open)}
                      />
                      <CommandBar me={me} destinations={visible} />
                      <ThemeSelector mode={themeMode} onChange={onThemeChange} />
                    </>
                  )}
                  <MoreMenu
                    label={'Compte de ' + me.name + ' · ' + roleLabels[me.role]}
                    icon={<Icon icon={UserRound} />}
                    alignment="end"
                    presentation="adaptive"
                    isDisabled={mutation.busy}
                    items={[
                      {
                        type: 'section',
                        title: me.name + ' · ' + roleLabels[me.role],
                        items: [
                          ...(installPrompt
                            ? [{ label: 'Installer l’application', onClick: () => void install() }]
                            : []),
                          {
                            label: 'Se déconnecter',
                            onClick: () => {
                              return void mutation.run(
                                () => call(client => client.auth.logout()),
                                () => {
                                  forgetSession()
                                  void auth.refresh()
                                },
                              )
                            },
                          },
                        ],
                      },
                    ]}
                  />
                </>
              }
            />
          </LayoutHeader>
        }
        content={<Suspense fallback={<PageLoading />}>{content}</Suspense>}
        end={
          isStudioOpen && !mobile ? (
            <LayoutPanel hasDivider width={400} padding={0} isScrollable={false} role="complementary" label="AI Studio">
              <Suspense fallback={<PageLoading />}>
                <Studio />
              </Suspense>
            </LayoutPanel>
          ) : undefined
        }
      />
    </AppShell>
  )
}
