import type { ReactNode } from 'react'
import { VStack } from '@astryxdesign/core/Stack'
import { Layout, LayoutContent, LayoutFooter, LayoutHeader } from '@astryxdesign/core/Layout'

interface PageLayoutProps {
  header: ReactNode
  navigation?: ReactNode | undefined
  footer?: ReactNode | undefined
  children: ReactNode
}

export function PageLayout({ header, navigation, footer, children }: PageLayoutProps) {
  return (
    <Layout
      height="fill"
      padding={4}
      header={
        <LayoutHeader hasDivider {...(navigation ? { paddingBlockEnd: 0 } : {})}>
          <VStack gap={3}>
            {header}
            {navigation}
          </VStack>
        </LayoutHeader>
      }
      content={
        <LayoutContent>
          <VStack gap={5}>{children}</VStack>
        </LayoutContent>
      }
      footer={footer ? <LayoutFooter hasDivider>{footer}</LayoutFooter> : undefined}
    />
  )
}
