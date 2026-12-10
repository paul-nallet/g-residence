import { Html } from 'effect/ui/html'
import { Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { sections } from './shared.ts'
import { WorksTable } from './WorksTable.ts'
import { SupplierEditor } from './editors.ts'
import { Page } from '../../components/Page.ts'
import { refetch } from '../../effect/queries.ts'
import { setCrumb } from '../../effect/browser.ts'
import { resultError } from '../../effect/errors.ts'
import { Badge, Token } from '../../components/Token.ts'
import { ActionButton } from '../../components/Button.ts'
import { List, ListItem } from '../../components/List.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { SelectField, TextField } from '../../components/Fields.ts'
import { Heading, Link, Span, Text } from '../../components/Text.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { TechnicalSupplier, TechnicalSuppliers } from '../../api/technical.ts'
import { ArchiveFilter, PAGE_SIZE, Supplier } from '../../../src/domain/technical.ts'

const supplierHref = (id: string) => '#technical/fournisseurs/' + id

export const SuppliersMessage = UiSchema.TaggedEnum({
  ChangedSearch: { q: Schema.String },
  ChangedArchived: { archived: ArchiveFilter },
  ChangedPage: { page: Schema.Number },
  RequestedEdit: { supplier: Schema.NullOr(Supplier) },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const RetrySuppliers = refetch('technical/RetrySuppliers', TechnicalSuppliers)

export const SuppliersNoDeps = Html.component({
  name: 'TechnicalSuppliers',
  props: Schema.Struct({}),
  model: Schema.Struct({
    q: Schema.String,
    archived: ArchiveFilter,
    page: Schema.Number,
    editing: Schema.Boolean,
    supplier: Schema.NullOr(Supplier),
    success: Schema.String,
  }),
  message: SuppliersMessage,
  queries: {
    suppliers: {
      query: TechnicalSuppliers,
      debounce: '250 millis',
      args: ({ model: { q, archived, page } }) => ({ query: { ...(q.trim() ? { q } : {}), archived, page } }),
    },
  },
}).make({
  init: () => ({ q: '', archived: 'no', page: 1, editing: false, supplier: null, success: '' }),
  update: {
    ChangedSearch: ($, { q }) => $.evolve({ q, page: 1 }),
    ChangedArchived: ($, { archived }) => $.evolve({ archived, page: 1 }),
    ChangedPage: ($, { page }) => $.evolve({ page }),
    RequestedEdit: ($, { supplier }) => $.evolve({ editing: true, supplier, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: false, supplier: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: false, supplier: null, success: message }),
    RequestedRetry: $ => $.run(RetrySuppliers.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const retry = SuppliersMessage.RequestedRetry()
    return Page(h, {
      ...sections.suppliers,
      actions: [
        ActionButton(h, {
          label: 'Ajouter un fournisseur',
          variant: 'primary',
          onPress: SuppliersMessage.RequestedEdit({ supplier: null }),
        }),
      ],
      children: [
        h.div.class(hstack({ gap: '3', flexWrap: 'wrap', alignItems: 'flex-end' })).children(
          TextField(h, {
            key: 'q',
            label: 'Rechercher',
            type: 'search',
            placeholder: 'Nom, métier, contact',
            value: model.q,
            onUpdate: q => SuppliersMessage.ChangedSearch({ q }),
          }),
          SelectField(h, {
            key: 'archived',
            label: 'Fournisseurs affichés',
            value: model.archived,
            options: [
              { value: 'no', label: 'Actifs' },
              { value: 'yes', label: 'Archivés' },
            ],
            onUpdate: archived => SuppliersMessage.ChangedArchived({ archived: archived || 'no' }),
          }),
        ),
        Feedback(h, { success: model.success }),
        AsyncResult.match(h.queries.suppliers, {
          onInitial: () => Loading(h, { error: '', retry }),
          onFailure: () => Loading(h, { error: resultError(h.queries.suppliers), retry }),
          onSuccess: ({ value: page }) => {
            if (!page.items.length) {
              return Text(h).children(
                model.archived === 'yes' || model.q
                  ? 'Aucun fournisseur ne correspond à ces critères.'
                  : 'Aucun fournisseur enregistré.',
              )
            }
            return h.div.class(stack({ gap: '3' })).children(
              DataTable(h, {
                label: 'Fournisseurs',
                rows: page.items,
                rowKey: row => row.id,
                columns: [
                  {
                    key: 'name',
                    header: 'Fournisseur',
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Link(h, supplierHref(row.id), [row.name]),
                          row.trades ? Span(h, { tone: 'muted', size: 'xs' }).children(row.trades) : null,
                        )
                    },
                  },
                  {
                    key: 'contact',
                    header: 'Contact',
                    cell: row => {
                      const reach = [row.phone, row.email].filter(Boolean).join(' · ')
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Span(h).children(row.contact || '—'),
                          reach ? Span(h, { tone: 'muted', size: 'xs' }).children(reach) : null,
                        )
                    },
                  },
                  {
                    key: 'works',
                    header: 'Chantiers actifs',
                    cell: row => (row.active_works ? Badge(h, row.active_works) : '—'),
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    cell: row => {
                      return ActionButton(h, {
                        label: 'Modifier',
                        size: 'sm',
                        onPress: SuppliersMessage.RequestedEdit({ supplier: row }),
                      }).attr('aria-label', 'Modifier ' + row.name)
                    },
                  },
                ],
              }),
              Pagination(h, {
                label: 'Pagination des fournisseurs',
                page: model.page,
                total: page.total,
                pageSize: PAGE_SIZE,
                onPage: next => SuppliersMessage.ChangedPage({ page: next }),
              }),
            )
          },
        }),
        model.editing
          ? SupplierEditor(h, {
              key: 'supplier:' + (model.supplier?.id ?? 'new'),
              props: { supplier: model.supplier },
              onEmit: {
                Closed: () => SuppliersMessage.ClosedEditor(),
                Saved: ({ message }) => SuppliersMessage.SavedEditor({ message }),
              },
            })
          : null,
      ],
    })
  },
})

export const Suppliers = SuppliersNoDeps.pipe(Component.provide(TechnicalSuppliers.layer))

export const SupplierDetailMessage = UiSchema.TaggedEnum({
  LoadedSupplier: { name: Schema.String },
  RequestedEdit: {},
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const RetrySupplier = refetch('technical/RetrySupplier', TechnicalSupplier)

export const SupplierDetailNoDeps = Html.component({
  name: 'TechnicalSupplier',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Struct({ editing: Schema.Boolean, success: Schema.String }),
  message: SupplierDetailMessage,
  queries: {
    supplier: {
      query: TechnicalSupplier,
      args: ({ props }) => ({ params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: supplier => SupplierDetailMessage.LoadedSupplier({ name: supplier.name }),
        })
      },
    },
  },
}).make({
  init: () => ({ editing: false, success: '' }),
  update: {
    LoadedSupplier: ($, { name }) => $.run(setCrumb(name)),
    RequestedEdit: $ => $.evolve({ editing: true, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: false }),
    SavedEditor: ($, { message }) => $.evolve({ editing: false, success: message }),
    RequestedRetry: $ => $.run(RetrySupplier.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const retry = SupplierDetailMessage.RequestedRetry()
    return AsyncResult.match(h.queries.supplier, {
      onInitial: () => Loading(h, { error: '', retry }),
      onFailure: () => Loading(h, { error: resultError(h.queries.supplier), retry }),
      onSuccess: ({ value: supplier }) => {
        return Page(h, {
          title: supplier.name,
          description: supplier.trades || undefined,
          actions: [ActionButton(h, { label: 'Modifier', onPress: SupplierDetailMessage.RequestedEdit() })],
          children: [
            supplier.archived ? h.div.children(Token(h, 'Archivé')) : null,
            Feedback(h, { success: model.success }),
            h.section.class(stack({ gap: '2' })).children(
              Heading(h, 2).children('Coordonnées'),
              List(h, {
                label: 'Coordonnées',
                dividers: true,
                children: [
                  ListItem(h, { key: 'contact', label: 'Contact', description: supplier.contact || 'Non renseigné' }),
                  ListItem(h, {
                    key: 'phone',
                    label: 'Téléphone',
                    description: supplier.phone || 'Non renseigné',
                    href: supplier.phone ? 'tel:' + supplier.phone.replace(/\s/g, '') : undefined,
                  }),
                  ListItem(h, {
                    key: 'email',
                    label: 'Email',
                    description: supplier.email || 'Non renseigné',
                    href: supplier.email ? 'mailto:' + supplier.email : undefined,
                  }),
                  supplier.notes ? ListItem(h, { key: 'notes', label: 'Notes', description: supplier.notes }) : null,
                ],
              }),
            ),
            h.section.class(stack({ gap: '2' })).children(
              Heading(h, 2).children('Travaux'),
              WorksTable(h, {
                key: 'works:' + supplier.id,
                props: { q: '', status: 'all', location: '', supplier: supplier.id, priority: 'all' },
              }),
            ),
            model.editing
              ? SupplierEditor(h, {
                  key: 'edit',
                  props: { supplier },
                  onEmit: {
                    Closed: () => SupplierDetailMessage.ClosedEditor(),
                    Saved: ({ message }) => SupplierDetailMessage.SavedEditor({ message }),
                  },
                })
              : null,
          ],
        })
      },
    })
  },
})

export const SupplierDetail = SupplierDetailNoDeps.pipe(Component.provide(TechnicalSupplier.layer))
