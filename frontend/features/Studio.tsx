import { Card } from '@astryxdesign/core/Card'
import { Icon } from '@astryxdesign/core/Icon'
import { Text } from '@astryxdesign/core/Text'
import { Token } from '@astryxdesign/core/Token'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { RotateCcw, Sparkles, X } from 'lucide-react'
import { Markdown } from '@astryxdesign/core/Markdown'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Layout, LayoutContent, LayoutFooter, LayoutHeader } from '@astryxdesign/core/Layout'
import {
  ChatComposer,
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
  ChatSystemMessage,
  ChatToolCalls,
} from '@astryxdesign/core/Chat'

import { call } from '../lib/api.ts'
import { useQuery } from '../lib/data.ts'
import type { StudioProposal, StudioStep } from '../../src/domain/studio.ts'

type Entry =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; steps: readonly StudioStep[]; proposals: readonly StudioProposal[] }
  | { role: 'notice'; content: string }

const apply = (proposal: StudioProposal) => {
  return call(client => {
    if (proposal.kind === 'stock_movement')
      return client.stock.move({ params: { id: proposal.itemId }, payload: proposal.movement })
    if (proposal.kind === 'meter_reading')
      return client.meters.record({ params: { id: proposal.meterId }, payload: proposal.reading })
    return client.cleaning.status({ params: { id: proposal.taskId }, payload: proposal.status })
  })
}

function Proposal({ proposal, onNotice }: { proposal: StudioProposal; onNotice: (message: string) => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'applied' | 'dismissed'>('idle')
  const confirm = async () => {
    setState('busy')
    try {
      await apply(proposal)
      setState('applied')
      onNotice('Appliqué : ' + proposal.summary)
    } catch (error) {
      setState('idle')
      onNotice('Échec : ' + (error instanceof Error ? error.message : 'action impossible.'))
    }
  }
  return (
    <Card variant="muted">
      <VStack gap={2}>
        <Text>{proposal.summary}</Text>
        {state === 'applied' && <Token label="Appliqué" color="green" size="sm" />}
        {state === 'dismissed' && <Token label="Écarté" color="gray" size="sm" />}
        {(state === 'idle' || state === 'busy') && (
          <HStack gap={2}>
            <Button label="Appliquer" size="sm" onClick={() => void confirm()} isLoading={state === 'busy'} />
            <Button
              label="Écarter"
              size="sm"
              variant="ghost"
              isDisabled={state === 'busy'}
              onClick={() => setState('dismissed')}
            />
          </HStack>
        )}
      </VStack>
    </Card>
  )
}

export function Studio({ route, onClose }: { route: string; onClose: () => void }) {
  const loadStatus = useCallback(() => call(client => client.studio.status()), []),
    status = useQuery('studio', loadStatus),
    [entries, setEntries] = useState<Entry[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    end = useRef<HTMLDivElement>(null)
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [entries, busy])
  const notice = (content: string) => setEntries(current => [...current, { role: 'notice', content }])
  const send = async (text: string) => {
    const content = text.trim()
    if (!content || busy) return
    const next: Entry[] = [...entries, { role: 'user', content }]
    setEntries(next)
    setBusy(true)
    setError('')
    try {
      const messages = next.flatMap(entry => {
        return entry.role === 'notice' || !entry.content ? [] : [{ role: entry.role, content: entry.content }]
      })
      const reply = await call(client => client.studio.ask({ payload: { messages, route } }))
      setEntries(current => {
        return [...current, { role: 'assistant', content: reply.text, steps: reply.steps, proposals: reply.proposals }]
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Le studio n’a pas répondu.')
    } finally {
      setBusy(false)
    }
  }
  const available = status.data?.available ?? false
  return (
    <Layout
      height="fill"
      padding={0}
      header={
        <LayoutHeader hasDivider padding={3}>
          <HStack gap={2} justify="between" align="center">
            <HStack gap={2} align="center">
              <Icon icon={Sparkles} />
              <Heading level={2}>AI Studio</Heading>
              {status.data && (
                <Token
                  label={available ? status.data.model : 'Non configuré'}
                  color={available ? 'blue' : 'gray'}
                  size="sm"
                />
              )}
            </HStack>
            <HStack gap={1}>
              <Button
                label="Nouvelle conversation"
                variant="ghost"
                size="sm"
                isIconOnly
                icon={<Icon icon={RotateCcw} />}
                isDisabled={busy || entries.length === 0}
                onClick={() => {
                  setEntries([])
                  setError('')
                }}
              />
              <Button
                label="Fermer le studio"
                variant="ghost"
                size="sm"
                isIconOnly
                icon={<Icon icon={X} />}
                onClick={onClose}
              />
            </HStack>
          </HStack>
        </LayoutHeader>
      }
      content={
        <LayoutContent padding={3}>
          {entries.length === 0 ? (
            <EmptyState
              isCompact
              icon={<Icon icon={Sparkles} />}
              title={available ? 'Questionnez la résidence' : 'Aucun fournisseur IA'}
              description={
                available
                  ? 'Ex. « Quels articles sont sous le seuil ? », « Qui entre cette semaine ? ». Les actions proposées attendent votre confirmation.'
                  : 'Renseignez AI_PROVIDER et la clé AI_API_KEY dans .dev.vars pour activer le studio.'
              }
            />
          ) : (
            <ChatMessageList density="compact" align="top" isStreaming={busy} ref={end}>
              {entries.map((entry, index) => {
                if (entry.role === 'notice') return <ChatSystemMessage key={index}>{entry.content}</ChatSystemMessage>
                if (entry.role === 'user')
                  return (
                    <ChatMessage key={index} sender="user">
                      <ChatMessageBubble>{entry.content}</ChatMessageBubble>
                    </ChatMessage>
                  )
                return (
                  <ChatMessage key={index} sender="assistant">
                    {entry.steps.length > 0 && (
                      <ChatMessageBubble variant="ghost" width="100%">
                        <ChatToolCalls
                          label={entry.steps.length + ' consultation(s)'}
                          calls={entry.steps.map((step, position) => {
                            return {
                              key: String(position),
                              name: step.label,
                              status: step.ok ? 'complete' : 'error',
                            }
                          })}
                        />
                      </ChatMessageBubble>
                    )}
                    {entry.content && (
                      <ChatMessageBubble variant="ghost">
                        <Markdown density="compact">{entry.content}</Markdown>
                      </ChatMessageBubble>
                    )}
                    {entry.proposals.length > 0 && (
                      <ChatMessageBubble variant="ghost" width="100%">
                        <VStack gap={2}>
                          {entry.proposals.map((proposal, position) => {
                            return <Proposal key={position} proposal={proposal} onNotice={notice} />
                          })}
                        </VStack>
                      </ChatMessageBubble>
                    )}
                  </ChatMessage>
                )
              })}
              {busy && <ChatSystemMessage>Analyse en cours…</ChatSystemMessage>}
            </ChatMessageList>
          )}
        </LayoutContent>
      }
      footer={
        <LayoutFooter padding={3}>
          <ChatComposer
            density="compact"
            placeholder="Posez une question ou décrivez une action…"
            isDisabled={!available || busy}
            onSubmit={value => void send(value)}
            {...(error ? { status: { type: 'error' as const, message: error } } : {})}
          />
        </LayoutFooter>
      }
    />
  )
}
