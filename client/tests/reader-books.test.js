import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daysFromToday } from '../src/utils/dates.js'
import { filterReaderBooks, readerBookRecords } from '../src/features/reader/readerBooks.js'
import { validHolds } from '../src/features/catalog/catalogValidation.js'

const loans = [
  {
    reserve_id: 1,
    ISBN: 'same',
    title: 'A book',
    author: 'Writer',
    due_date: daysFromToday(0),
    reserve_date: daysFromToday(-14),
    return_date: null,
  },
  {
    reserve_id: 2,
    ISBN: 'same',
    title: 'A book',
    author: 'Writer',
    due_date: daysFromToday(-1),
    reserve_date: daysFromToday(-15),
    return_date: null,
  },
  {
    reserve_id: 3,
    ISBN: 'other',
    title: 'Returned book',
    due_date: daysFromToday(-10),
    reserve_date: daysFromToday(-24),
    return_date: daysFromToday(-11),
  },
]
const holds = [
  {
    hold_id: 1,
    ISBN: 'hold',
    title: 'Held book',
    author: 'Another Writer',
    status: 'WAITING',
    queue_position: 2,
    created_at: daysFromToday(0),
  },
  {
    hold_id: 2,
    ISBN: 'same',
    title: 'A book',
    status: 'FULFILLED',
    created_at: daysFromToday(-20),
  },
  {
    hold_id: 3,
    ISBN: 'hold',
    title: 'Held book',
    status: 'CANCELLED',
    created_at: daysFromToday(-25),
  },
]
const records = readerBookRecords(loans, holds)
const keys = (filter, query = '') =>
  filterReaderBooks(records, filter, query)
    .map((r) => r.key)
    .sort()

test('book filters distinguish current, waiting, history and overdue records', () => {
  assert.equal(keys('all').length, 6)
  assert.equal(new Set(keys('all')).size, 6)
  assert.deepEqual(keys('current'), ['loan-1', 'loan-2'])
  assert.deepEqual(keys('holds'), ['hold-1'])
  assert.deepEqual(keys('history'), ['hold-2', 'hold-3', 'loan-3'])
  assert.deepEqual(keys('overdue'), ['loan-2'])
  assert.deepEqual(
    filterReaderBooks(records, 'current', '').map((r) => r.key),
    ['loan-2', 'loan-1'],
  )
  assert.deepEqual(keys('holds', '  another writer  '), ['hold-1'])
  assert.deepEqual(keys('current', 'same'), ['loan-1', 'loan-2'])
  assert.deepEqual(keys('all', 'missing'), [])
  assert.equal(loans[0].key, undefined, 'source records are not mutated')
})

test('closed holds do not require queue positions, waiting holds still do', () => {
  assert.equal(validHolds(holds), true)
  assert.equal(validHolds([{ ...holds[0], queue_position: 0 }]), false)
  assert.equal(validHolds([{ ...holds[0], status: 'UNKNOWN' }]), false)
})
