import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDemoCatalog } from '../src/data/demoCatalog.js'
import { matchesBook, countAvailable, reservationError } from '../src/utils/catalog.js'

test('search supports title, author, ISBN, whitespace, case, and explicit fields', () => {
  const book = createDemoCatalog()[0]
  assert.equal(matchesBook(book, '  PRIDE  '), true)
  assert.equal(matchesBook(book, 'austen'), true)
  assert.equal(matchesBook(book, '9780141439518', 'ISBN'), true)
  assert.equal(matchesBook(book, 'austen', 'author'), true)
  assert.equal(matchesBook(book, 'austen', 'title'), false)
  assert.equal(matchesBook(book, 'not in the catalog'), false)
  assert.equal(matchesBook(book, ''), true)
})

test('availability excludes active loans and repair copies, and includes returned copies', () => {
  const copies = [
    { copy_id: 1, ISBN: 'a', copy_condition: 'GOOD' },
    { copy_id: 2, ISBN: 'a', copy_condition: 'GOOD' },
    { copy_id: 3, ISBN: 'a', copy_condition: 'REPAIR' },
    { copy_id: 4, ISBN: 'a', copy_condition: 'FAIR' },
    { copy_id: 5, ISBN: 'b', copy_condition: 'GOOD' },
  ]
  const loans = [
    { copy_id: 1, return_date: null },
    { copy_id: 2, return_date: '2026-11-10' },
  ]
  assert.equal(countAvailable(copies, loans, 'a'), 2)
  assert.equal(countAvailable(copies, loans, 'missing'), 0)
})

test('reservations require unavailable copies and reject duplicate waiting requests', () => {
  const available = createDemoCatalog().find((book) => book.available_copies > 0)
  const unavailable = createDemoCatalog().find((book) => book.available_copies === 0)
  assert.match(reservationError(available, []), /Copies are available/)
  assert.equal(reservationError(unavailable, []), '')
  assert.match(
    reservationError(unavailable, [{ ISBN: unavailable.ISBN, status: 'WAITING' }]),
    /already/,
  )
  assert.equal(reservationError(unavailable, [{ ISBN: unavailable.ISBN, status: 'CANCELLED' }]), '')
})
