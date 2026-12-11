import { Schema } from 'effect'
import { Component, UiSchema } from 'effect/ui'
import { Html, HtmlCommand } from 'effect/ui/html'
import { ChevronsDownUp, ChevronsUpDown, Plus, Trash2 } from 'lucide'

import { Badge } from '../../components/Token.ts'
import { examples, kinds, kindTitles } from './labels.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { Heading, Span, Text } from '../../components/Text.ts'
import { input } from '../../../styled-system/recipes/index.js'
import { CleaningItemKind } from '../../../src/domain/cleaning.ts'
import { ActionButton, ToggleButton } from '../../components/Button.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'

export const Point = Schema.Struct({
  id: Schema.optionalKey(Schema.String),
  kind: CleaningItemKind,
  label: Schema.String,
})
export type Point = typeof Point.Type
const Row = Schema.Struct({
  key: Schema.String,
  id: Schema.optionalKey(Schema.String),
  kind: CleaningItemKind,
  label: Schema.String,
})
type Row = typeof Row.Type

export const pointsOf = (rows: ReadonlyArray<Point>) => {
  return kinds.flatMap(kind => {
    return rows
      .filter(row => row.kind === kind && row.label.trim())
      .map(({ id, label }) => ({ ...(id ? { id } : {}), kind, label: label.trim() }))
  })
}

const RowInput = Html.ref('Checklist.row', 'input')
const silent = () => Component.noop

export const ChecklistEvents = UiSchema.TaggedEnum({ Changed: { points: Schema.Array(Point) } })
export const ChecklistMessage = UiSchema.TaggedEnum({
  Typed: { key: Schema.String, label: Schema.String },
  Added: { kind: CleaningItemKind, after: Schema.String, labels: Schema.Array(Schema.String) },
  Pasted: { key: Schema.String, lines: Schema.Array(Schema.String) },
  Removed: { key: Schema.String, focus: Schema.String },
  Folded: { key: Schema.String },
  Picked: { key: Schema.String, action: Schema.String },
})

const insert = (rows: ReadonlyArray<Row>, after: string, created: ReadonlyArray<Row>) => {
  const index = after ? rows.findIndex(row => row.key === after) + 1 : rows.length
  return [...rows.slice(0, index), ...created, ...rows.slice(index)]
}

const move = (rows: ReadonlyArray<Row>, key: string, offset: number) => {
  const row = rows.find(item => item.key === key)
  if (!row) return rows
  const siblings = rows.filter(item => item.kind === row.kind)
  const target = siblings[siblings.indexOf(row) + offset]
  if (!target) return rows
  return rows.map(item => {
    if (item.key === key) return target
    return item.key === target.key ? row : item
  })
}

const switched = (kind: CleaningItemKind): CleaningItemKind => (kind === 'task' ? 'check' : 'task')

const picked = (rows: ReadonlyArray<Row>, key: string, action: string): ReadonlyArray<Row> => {
  if (action === 'up') return move(rows, key, -1)
  if (action === 'down') return move(rows, key, 1)
  return rows.map(row => (row.key === key ? { ...row, kind: switched(row.kind) } : row))
}

const pastedLines = (text: string) => {
  return text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
}

const fieldName = (kind: CleaningItemKind, index: number) => kindTitles[kind] + ', point ' + (index + 1)

export const Checklist = Html.component({
  name: 'Checklist',
  props: Schema.Struct({ points: Schema.Array(Point), description: Schema.String }),
  model: Schema.Struct({ rows: Schema.Array(Row), next: Schema.Number, unfolded: Schema.Array(Schema.String) }),
  message: ChecklistMessage,
  events: ChecklistEvents,
}).make({
  init: ({ props }) => {
    return {
      rows: props.points.map((point, index) => ({ ...point, key: 'p' + index })),
      next: props.points.length,
      unfolded: [],
    }
  },
  update: {
    Typed: ($, { key, label }) => {
      const rows = $.model.rows.map(row => (row.key === key ? { ...row, label } : row))
      return $.evolve({ rows }).emit(ChecklistEvents.Changed({ points: pointsOf(rows) }))
    },
    Added: ($, { kind, after, labels }) => {
      const created = labels.map((label, index) => ({ key: 'p' + ($.model.next + index), kind, label }))
      const rows = insert($.model.rows, after, created)
      return $.evolve({ rows, next: $.model.next + created.length })
        .emit(ChecklistEvents.Changed({ points: pointsOf(rows) }))
        .run(HtmlCommand.focus(RowInput.at(created.at(-1)?.key ?? ''), silent))
    },
    Pasted: ($, { key, lines }) => {
      const row = $.model.rows.find(item => item.key === key)
      if (!row) return $
      const created = lines
        .slice(1)
        .map((label, index) => ({ key: 'p' + ($.model.next + index), kind: row.kind, label }))
      const rows = insert(
        $.model.rows.map(item => (item.key === key ? { ...item, label: item.label + lines[0] } : item)),
        key,
        created,
      )
      return $.evolve({ rows, next: $.model.next + created.length })
        .emit(ChecklistEvents.Changed({ points: pointsOf(rows) }))
        .run(HtmlCommand.focus(RowInput.at(created.at(-1)?.key ?? key), silent))
    },
    Removed: ($, { key, focus }) => {
      const rows = $.model.rows.filter(row => row.key !== key)
      const next = $.evolve({ rows }).emit(ChecklistEvents.Changed({ points: pointsOf(rows) }))
      return focus ? next.run(HtmlCommand.focus(RowInput.at(focus), silent)) : next
    },
    Folded: ($, { key }) => {
      const unfolded = $.model.unfolded.includes(key)
        ? $.model.unfolded.filter(item => item !== key)
        : [...$.model.unfolded, key]
      return $.evolve({ unfolded })
    },
    Picked: ($, { key, action }) => {
      const rows = picked($.model.rows, key, action)
      return $.evolve({ rows }).emit(ChecklistEvents.Changed({ points: pointsOf(rows) }))
    },
  },
  view: (h, model) => {
    const field = (row: Row, index: number, list: ReadonlyArray<Row>) => {
      const name = fieldName(row.kind, index)
      if (model.unfolded.includes(row.key)) {
        return h.textarea
          .class(input({ kind: 'area' }))
          .attrs({
            'aria-label': name,
            'placeholder': examples[row.kind],
            'rows': String(Math.min(6, Math.ceil(row.label.length / 32) + 1)),
          })
          .value(row.label)
          .on('input', ({ value }) => ChecklistMessage.Typed({ key: row.key, label: value.replace(/\s*\n\s*/g, ' ') }))
      }
      return h.input
        .ref(RowInput.at(row.key))
        .class(input({ kind: 'text' }))
        .attrs({ 'type': 'text', 'aria-label': name, 'placeholder': examples[row.kind] })
        .value(row.label)
        .on('input', ({ value }) => ChecklistMessage.Typed({ key: row.key, label: value }))
        .on(
          'keydown',
          ({ key, composing }) => {
            if (composing) return undefined
            if (key === 'Enter') return ChecklistMessage.Added({ kind: row.kind, after: row.key, labels: [''] })
            if (key === 'Backspace' && !row.label) {
              return ChecklistMessage.Removed({ key: row.key, focus: list[index - 1]?.key ?? '' })
            }
            return undefined
          },
          { preventDefault: true },
        )
        .on(
          'paste',
          ({ text }) => {
            const lines = pastedLines(text)
            return lines.length < 2 ? undefined : ChecklistMessage.Pasted({ key: row.key, lines })
          },
          { preventDefault: true },
        )
    }
    const rowView = (row: Row, index: number, list: ReadonlyArray<Row>) => {
      const name = row.label || fieldName(row.kind, index)
      const open = model.unfolded.includes(row.key)
      return h.div
        .key(row.key)
        .class(hstack({ gap: '1', alignItems: 'center' }))
        .children(
          h.div.class(stack({ flex: '1', minWidth: '0' })).children(field(row, index, list)),
          ToggleButton(h, {
            label: 'Saisie sur plusieurs lignes : ' + name,
            icon: open ? ChevronsDownUp : ChevronsUpDown,
            iconOnly: true,
            variant: 'ghost',
            size: 'sm',
            pressed: open,
            onToggle: () => ChecklistMessage.Folded({ key: row.key }),
          }),
          ActionButton(h, {
            label: 'Supprimer : ' + name,
            icon: Trash2,
            iconOnly: true,
            variant: 'ghost',
            size: 'sm',
            onPress: ChecklistMessage.Removed({ key: row.key, focus: '' }),
          }),
          ActionMenu(h, {
            key: 'menu:' + row.key,
            props: {
              label: 'Autres actions : ' + name,
              variant: 'ghost',
              actions: [
                ...(index > 0 ? [{ value: 'up', label: 'Monter' }] : []),
                ...(index < list.length - 1 ? [{ value: 'down', label: 'Descendre' }] : []),
                {
                  value: 'switch',
                  label: row.kind === 'task' ? 'Passer en « À vérifier »' : 'Passer en « À faire »',
                },
              ],
            },
            onEmit: { Picked: ({ value }) => ChecklistMessage.Picked({ key: row.key, action: value }) },
          }),
        )
    }
    return h.div.class(stack({ gap: '4' })).children(
      h.props.description ? Text(h, { tone: 'muted' }).children(h.props.description) : null,
      kinds.map(kind => {
        const list = model.rows.filter(row => row.kind === kind)
        return h.div
          .key(kind)
          .class(stack({ gap: '2' }))
          .children(
            h.div
              .class(hstack({ gap: '2' }))
              .children(
                Heading(h, 3).children(kindTitles[kind]),
                Badge(h, String(list.filter(row => row.label.trim()).length)),
              ),
            list.map((row, index) => rowView(row, index, list)),
            h.div.children(
              ActionButton(h, {
                label: kind === 'task' ? 'Ajouter un point à faire' : 'Ajouter un point à vérifier',
                icon: Plus,
                variant: 'ghost',
                size: 'sm',
                onPress: ChecklistMessage.Added({ kind, after: list.at(-1)?.key ?? '', labels: [''] }),
              }),
            ),
          )
      }),
      Span(h, { tone: 'muted', size: 'xs' }).children(
        'Entrée ajoute la ligne suivante, Retour arrière efface une ligne vide, coller une liste crée un point par ligne. Les lignes vides sont ignorées.',
      ),
    )
  },
})
