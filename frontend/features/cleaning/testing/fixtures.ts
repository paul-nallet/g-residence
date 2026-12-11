import type { CleaningItem, CleaningTask, CleaningTaskDetail } from '../../../../src/domain/cleaning.ts'

export const task: CleaningTask = {
  priority: 'normal',
  id: 't1',
  type: 'routine',
  lot_id: 'l1',
  lot_number: 'A201',
  place_id: null,
  place_name: '',
  building_name: 'Bâtiment A',
  cleanliness: 'dirty',
  arrival: false,
  agent_id: 'a1',
  agent_name: 'Fatou Diallo',
  day: '2026-12-11',
  status: 'planned',
  template_name: 'Ménage standard',
  note: 'Clé à l’accueil',
  report: '',
  completed_at: null,
  completed_by: null,
  position: null,
  review: null,
  reviewed_at: null,
  reviewed_by: null,
  comments: 0,
  total: 2,
  handled: 0,
  issues: 0,
  remarks: [],
}

const item = (id: string, kind: CleaningItem['kind'], label: string): CleaningItem => {
  return {
    id,
    kind,
    label,
    state: 'todo',
    note: '',
    updated_by: null,
    updated_at: null,
    issue_id: null,
    issue_status: null,
  }
}

export const detail: CleaningTaskDetail = {
  task,
  items: [item('i1', 'task', 'Aspirer les sols'), item('i2', 'check', 'Ampoules fonctionnelles')],
  comments: [],
  supplies: [],
}
