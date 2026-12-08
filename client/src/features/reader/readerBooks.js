import { matchesBook } from '../../utils/catalog.js'
import { daysUntil } from '../../utils/dates.js'

export const BOOK_FILTERS = [
  ['all', 'All books'],
  ['current', 'Current loans'],
  ['holds', 'Books on hold'],
  ['history', 'History'],
  ['overdue', 'Overdue books'],
]

// Keep each borrowing/hold event, including repeated borrowing of the same title.
export function readerBookRecords(loans, holds) {
  return [
    ...loans.map((loan) => ({ ...loan, kind: 'loan', key: `loan-${loan.reserve_id}` })),
    ...holds.map((hold) => ({ ...hold, kind: 'hold', key: `hold-${hold.hold_id}` })),
  ]
}

export function filterReaderBooks(records, filter, query) {
  return records
    .filter((record) => {
      if (!matchesBook(record, query)) return false
      const current = record.kind === 'loan' && !record.return_date
      switch (filter) {
        case 'current':
          return current
        case 'holds':
          return record.kind === 'hold' && record.status === 'WAITING'
        case 'history':
          return record.kind === 'loan' ? Boolean(record.return_date) : record.status !== 'WAITING'
        case 'overdue':
          return current && daysUntil(record.due_date) < 0
        default:
          return true
      }
    })
    .sort((a, b) => {
      if (filter === 'current' || filter === 'overdue') return a.due_date.localeCompare(b.due_date)
      const activityDate = (record) =>
        record.kind === 'hold' ? record.created_at : record.return_date || record.reserve_date
      return (
        String(activityDate(b) || '').localeCompare(String(activityDate(a) || '')) ||
        a.key.localeCompare(b.key)
      )
    })
}
