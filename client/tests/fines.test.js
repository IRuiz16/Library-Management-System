import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoFines, formatMoney } from '../src/utils/fines.js'

test('demo fines block holds at $5 and allow balances below $5', () => {
  const loan = { due_date: '2026-12-01', return_date: '2026-12-21' }
  assert.equal(demoFines([loan]).fine_balance_cents, 500)
  assert.equal(demoFines([loan]).hold_blocked, true)
  const below = { ...loan, return_date: '2026-12-20' }
  assert.equal(demoFines([below]).fine_balance_cents, 475)
  assert.equal(demoFines([below]).hold_blocked, false)
  const over = { ...loan, return_date: '2026-12-22' }
  assert.equal(demoFines([over]).fine_balance_cents, 525)
  assert.equal(demoFines([over]).hold_blocked, true)
  assert.equal(demoFines([{ ...loan, return_date: null }]).fine_balance_cents, 0)
  assert.equal(demoFines([{ ...loan, return_date: '2026-11-30' }]).fine_balance_cents, 0)
  assert.equal(formatMoney(25), '$0.25')
  assert.equal(formatMoney(525), '$5.25')
})
