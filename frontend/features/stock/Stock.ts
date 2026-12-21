import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { StockList } from '../../api/stock.ts'
import { StockDrafts } from './StockDrafts.ts'
import { Page } from '../../components/Page.ts'
import { Card } from '../../components/Card.ts'
import { dateLabel } from '../../lib/format.ts'
import { refetch } from '../../effect/queries.ts'
import { paramsOf } from '../../effect/params.ts'
import { StockDistribution } from './StockCharts.ts'
import { NavLinks } from '../../components/NavLinks.ts'
import { ActionButton } from '../../components/Button.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { stockFilters } from '../../../src/domain/studio.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { Banner, Feedback, Loading } from '../../components/Feedback.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { navigate, setCrumb, setHashParams } from '../../effect/browser.ts'
import { SelectField, TextField, FieldRow } from '../../components/Fields.ts'
import { NotificationsList, NotificationsRead } from '../../api/notifications.ts'
import { MovementKind, PAGE_SIZE, StockItem, StockLevelFilter, StockView } from '../../../src/domain/stock.ts'
import {
  amount,
  DeleteItemDialog,
  DeleteViewDialog,
  ItemEditor,
  LevelToken,
  MovementEditor,
  ThresholdEditor,
  ViewEditor,
  movementLabels,
} from './editors.ts'

const Editing = Schema.Union([
  Schema.TaggedStruct('Add', {}),
  Schema.TaggedStruct('Edit', { item: StockItem }),
  Schema.TaggedStruct('Move', { item: StockItem, kind: MovementKind }),
  Schema.TaggedStruct('Threshold', { item: StockItem }),
  Schema.TaggedStruct('Delete', { item: StockItem }),
  Schema.TaggedStruct('View', { view: Schema.NullOr(StockView) }),
  Schema.TaggedStruct('DeleteView', { view: StockView }),
])
type Editing = typeof Editing.Type

export const StockMessage = UiSchema.TaggedEnum({
  LoadedStock: {},
  ChangedSearch: { q: Schema.String },
  ChangedCategory: { category: Schema.String },
  ChangedLevel: { level: StockLevelFilter },
  ChangedPage: { page: Schema.Number },
  RequestedEdit: { editing: Editing },
  PickedItemAction: { item: StockItem, value: Schema.String },
  PickedViewAction: { view: StockView, value: Schema.String },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
  RequestedReadNotification: { id: Schema.String },
  NotificationRead: {},
  NotificationReadFailed: { error: Schema.String },
})

const RetryStock = refetch('stock/RetryList', StockList)
const edit = (editing: Editing) => StockMessage.RequestedEdit({ editing })

export const StockNoDeps = Html.component({
  name: 'Stock',
  props: Schema.Struct({
    query: Schema.String,
    today: Schema.String,
    canManage: Schema.optionalKey(Schema.Boolean),
  }),
  model: Schema.Struct({
    view: Schema.String,
    q: Schema.String,
    category: Schema.String,
    level: StockLevelFilter,
    page: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
    notificationError: Schema.String,
  }),
  message: StockMessage,
  queries: {
    stock: {
      query: StockList,
      debounce: '250 millis',
      args: ({ model }) => {
        const { q, category, view, level, page } = model
        return { query: { q, category, view, level, page } }
      },
      onChange: result => {
        const value = AsyncResult.getOrElse(result, () => null)
        return value ? StockMessage.LoadedStock() : undefined
      },
    },
    notifications: {
      query: NotificationsList,
      args: ({ props }) => (props.canManage ? {} : undefined),
    },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    return {
      ...stockFilters(params),
      editing: null,
      success: '',
      notificationError: '',
    }
  },
  update: {
    LoadedStock: $ => {
      const value = AsyncResult.getOrElse($.queries.stock, () => null)
      const current = value?.views.find(item => item.id === $.model.view)
      const lastPage = Math.max(1, Math.ceil((value?.total ?? 0) / PAGE_SIZE))
      const next = $.model.page > lastPage ? $.evolve({ page: lastPage }) : $
      return next.run(setCrumb(current?.name ?? ''))
    },
    ChangedSearch: ($, { q }) => $.evolve({ q, page: 1 }).run(setHashParams({ q, page: '' })),
    ChangedCategory: ($, { category }) => {
      return $.evolve({ category, page: 1 }).run(setHashParams({ categorie: category, page: '' }))
    },
    ChangedLevel: ($, { level }) => {
      return $.evolve({ level, page: 1 }).run(setHashParams({ niveau: level === 'all' ? '' : level, page: '' }))
    },
    ChangedPage: ($, { page }) => $.evolve({ page }).run(setHashParams({ page: page === 1 ? '' : String(page) })),
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '' }),
    PickedItemAction: ($, { item, value }) => {
      if (value === 'threshold') return $.evolve({ editing: { _tag: 'Threshold', item }, success: '' })
      if (value === 'edit') return $.evolve({ editing: { _tag: 'Edit', item }, success: '' })
      if (value === 'delete') return $.evolve({ editing: { _tag: 'Delete', item }, success: '' })
      return $.run(navigate('#stock/' + item.id))
    },
    PickedViewAction: ($, { view, value }) => {
      return $.evolve({
        editing: value === 'delete' ? { _tag: 'DeleteView', view } : { _tag: 'View', view },
        success: '',
      })
    },
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => {
      const removedView = $.model.editing?._tag === 'DeleteView'
      const next = $.evolve({ editing: null, success: message })
      return removedView ? next.run(navigate('#stock')) : next
    },
    RequestedRetry: $ => $.run(RetryStock.make().pipe(Command.asNoop)),
    RequestedReadNotification: ($, { id }) => {
      return $.evolve({ notificationError: '' }).run(
        NotificationsRead.make({ params: { id } }).pipe(
          Command.match({
            onSuccess: () => StockMessage.NotificationRead(),
            onFailure: error => StockMessage.NotificationReadFailed({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    NotificationRead: $ => $.evolve({ success: 'Notification marquée comme lue.', notificationError: '' }),
    NotificationReadFailed: ($, { error }) => $.evolve({ notificationError: error }),
  },
  view: (h, model) => {
    const value = AsyncResult.getOrElse(h.queries.stock, () => null)
    const notifications = AsyncResult.getOrElse(h.queries.notifications, () => null)
    const categories = value?.categories ?? []
    const views = value?.views ?? []
    const current = views.find(item => item.id === model.view)
    const scoped = current ? categories.filter(item => current.categories.includes(item.id)) : categories
    const low = value?.low ?? 0
    const editing = model.editing
    const onEmit = {
      Closed: () => StockMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => StockMessage.SavedEditor({ message }),
    }
    const emptyText = () => {
      if (model.q || model.category || model.level !== 'all') return 'Aucun article ne correspond à ces critères.'
      if (current) return 'Aucun article dans la vue ' + current.name + '.'
      return 'Aucun article. Ajoutez le premier : couette, tabouret, brosse à toilette…'
    }
    return Page(h, {
      title: 'Stocks',
      description: 'Réserve d’équipements et de consommables de la résidence.',
      actions: [
        ActionButton(h, { label: 'Nouvelle vue', onPress: edit({ _tag: 'View', view: null }) }),
        ActionButton(h, { label: 'Ajouter un article', variant: 'primary', onPress: edit({ _tag: 'Add' }) }),
      ],
      nav: views.length
        ? [
            h.div
              .class(hstack({ gap: '2', justify: 'space-between', flexWrap: 'wrap', alignItems: 'flex-end' }))
              .children(
                NavLinks(h, {
                  label: 'Vues du stock',
                  current: model.view || 'all',
                  links: [
                    { id: 'all', label: 'Tous les articles', href: '#stock' },
                    ...views.map(item => {
                      return {
                        id: item.id,
                        label: item.name + (item.low > 0 ? ` (${item.low})` : ''),
                        href: '#stock?vue=' + encodeURIComponent(item.id),
                      }
                    }),
                  ],
                }),
                current
                  ? ActionMenu(h, {
                      key: 'view-menu:' + current.id,
                      props: {
                        label: 'Actions de la vue ' + current.name,
                        actions: [
                          { value: 'edit', label: 'Modifier la vue' },
                          { value: 'delete', label: 'Supprimer la vue', danger: true },
                        ],
                      },
                      onEmit: {
                        Picked: picked => StockMessage.PickedViewAction({ view: current, value: picked.value }),
                      },
                    })
                  : null,
              ),
          ]
        : undefined,
      children: [
        notifications && notifications.items.length
          ? Card(h, {
              title: 'Mouvements de stock refusés',
              children: notifications.items.map(item => {
                return h.div
                  .key(item.id)
                  .class(stack({ gap: '1' }))
                  .children(
                    Link(h, '#stock/' + item.item_id, [item.item_name]),
                    Text(h, { tone: 'muted', size: 'sm' }).children(
                      movementLabels[item.kind] +
                        ' de ' +
                        amount(item.quantity, item.unit) +
                        ' · refusé le ' +
                        dateLabel(item.day),
                    ),
                    item.comment ? Text(h, { size: 'sm' }).children(item.comment) : null,
                    ActionButton(h, {
                      label: 'Marquer comme lu',
                      size: 'sm',
                      variant: 'ghost',
                      onPress: StockMessage.RequestedReadNotification({ id: item.id }),
                    }).attr('aria-label', 'Marquer comme lue la notification ' + item.item_name),
                  )
              }),
            })
          : null,
        StockDrafts(h, {
          key: 'drafts',
          onEmit: { Changed: () => undefined },
          props: { today: h.props.today, itemId: '' },
        }),
        model.view && value && !current
          ? Banner(h, 'error', 'Cette vue n’existe plus. Revenez à tous les articles.')
          : null,
        value
          ? h.div.class(hstack({ justify: 'space-between', gap: '3', flexWrap: 'wrap' })).children(
              StockDistribution(h, value.levels),
              low > 0 && model.level !== 'alert'
                ? ActionButton(h, {
                    label: 'À réapprovisionner (' + low + ')',
                    onPress: StockMessage.ChangedLevel({ level: 'alert' }),
                  })
                : null,
            )
          : null,
        FieldRow(h, 'filters').children(
          TextField(h, {
            key: 'q',
            label: 'Rechercher un article',
            type: 'search',
            placeholder: 'Nom ou catégorie',
            value: model.q,
            onUpdate: q => StockMessage.ChangedSearch({ q }),
          }),
          SelectField(h, {
            key: 'category',
            label: 'Catégorie',
            value: model.category || 'all',
            options: [
              { value: 'all', label: 'Toutes les catégories' },
              ...scoped.map(item => ({ value: item.id, label: item.name })),
            ],
            onUpdate: category => StockMessage.ChangedCategory({ category: category === 'all' ? '' : category }),
          }),
          SelectField(h, {
            key: 'level',
            label: 'Articles affichés',
            value: model.level,
            options: [
              { value: 'all', label: 'Tous' },
              { value: 'out', label: 'En rupture' },
              { value: 'low', label: 'Stock faible' },
              { value: 'ok', label: 'Au-dessus du seuil' },
              { value: 'alert', label: `À réapprovisionner (${low})` },
            ],
            onUpdate: level => {
              return StockMessage.ChangedLevel({
                level: StockLevelFilter.literals.find(option => option === level) ?? 'all',
              })
            },
          }),
        ),
        Feedback(h, { success: model.success, error: model.notificationError }),
        AsyncResult.match(h.queries.stock, {
          onInitial: () => Loading(h, { error: '', retry: StockMessage.RequestedRetry() }),
          onFailure: () => Loading(h, { error: resultError(h.queries.stock), retry: StockMessage.RequestedRetry() }),
          onSuccess: ({ value: page }) => {
            if (!page.items.length) return Text(h).children(emptyText())
            return h.div.class(stack({ gap: '3' })).children(
              DataTable(h, {
                label: 'Articles en stock',
                rows: page.items,
                rowKey: row => row.id,
                columns: [
                  {
                    key: 'name',
                    header: 'Article',
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Link(h, '#stock/' + row.id, [row.name]),
                          row.categories.length
                            ? Span(h, { tone: 'muted', size: 'xs' }).children(row.categories.join(' · '))
                            : null,
                        )
                    },
                  },
                  {
                    key: 'quantity',
                    header: 'En stock',
                    nowrap: true,
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Span(h, { bold: true }).children(amount(row.quantity, row.unit)),
                          Span(h, { tone: 'muted', size: 'xs' }).children('Seuil ' + row.threshold),
                        )
                    },
                  },
                  { key: 'level', header: 'État', cell: row => LevelToken(h, row.level) },
                  {
                    key: 'actions',
                    header: 'Actions',
                    cell: row => {
                      return h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                        ActionButton(h, {
                          label: 'Entrée',
                          onPress: edit({ _tag: 'Move', item: row, kind: 'in' }),
                        }).attr('aria-label', 'Entrée de ' + row.name),
                        ActionButton(h, {
                          label: 'Sortie',
                          disabled: row.quantity === 0,
                          onPress: edit({ _tag: 'Move', item: row, kind: 'out' }),
                        }).attr('aria-label', 'Sortie de ' + row.name),
                        ActionButton(h, {
                          label: 'Mettre à jour',
                          onPress: edit({ _tag: 'Move', item: row, kind: 'count' }),
                        }).attr('aria-label', 'Mettre à jour le stock de ' + row.name),
                        ActionMenu(h, {
                          key: 'menu:' + row.id,
                          props: {
                            label: 'Autres actions pour ' + row.name,
                            actions: [
                              { value: 'threshold', label: 'Modifier le seuil' },
                              { value: 'edit', label: 'Modifier l’article' },
                              { value: 'open', label: 'Ouvrir la fiche', href: '#stock/' + row.id },
                              { value: 'delete', label: 'Supprimer l’article', danger: true, group: 'Suppression' },
                            ],
                          },
                          onEmit: {
                            Picked: picked => StockMessage.PickedItemAction({ item: row, value: picked.value }),
                          },
                        }),
                      )
                    },
                  },
                ],
              }),
              Pagination(h, {
                label: 'Pagination des articles',
                page: model.page,
                total: page.total,
                pageSize: PAGE_SIZE,
                onPage: next => StockMessage.ChangedPage({ page: next }),
              }),
            )
          },
        }),
        editing?._tag === 'Add'
          ? ItemEditor(h, {
              key: 'add',
              props: {
                item: null,
                categories: categories.map(item => item.name),
                initialCategories: scoped.length === 1 && current && scoped[0] ? [scoped[0].name] : [],
              },
              onEmit,
            })
          : null,
        editing?._tag === 'Edit'
          ? ItemEditor(h, {
              key: 'edit:' + editing.item.id,
              props: { item: editing.item, categories: categories.map(item => item.name), initialCategories: [] },
              onEmit,
            })
          : null,
        editing?._tag === 'Move'
          ? MovementEditor(h, {
              key: `move:${editing.item.id}:${editing.kind}`,
              props: { item: editing.item, kind: editing.kind, today: h.props.today },
              onEmit,
            })
          : null,
        editing?._tag === 'Threshold'
          ? ThresholdEditor(h, { key: 'threshold:' + editing.item.id, props: { item: editing.item }, onEmit })
          : null,
        editing?._tag === 'Delete'
          ? DeleteItemDialog(h, { key: 'delete:' + editing.item.id, props: { item: editing.item }, onEmit })
          : null,
        editing?._tag === 'View'
          ? ViewEditor(h, {
              key: 'view:' + (editing.view?.id ?? 'new'),
              props: { view: editing.view, categories },
              onEmit,
            })
          : null,
        editing?._tag === 'DeleteView'
          ? DeleteViewDialog(h, { key: 'delete-view:' + editing.view.id, props: { view: editing.view }, onEmit })
          : null,
      ],
    })
  },
})

export const Stock = StockNoDeps.pipe(
  Component.provide(Layer.mergeAll(StockList.layer, NotificationsList.layer, NotificationsRead.layer)),
)
