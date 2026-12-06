export const DAILY_FINE_CENTS = 25
export const HOLD_LIMIT_CENTS = 500

export function formatMoney(cents) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
}

// Demo accounts have no server balance; use only their fictional returned loans.
export function demoFines(loans) {
  const balance = loans.reduce((total, loan) => {
    if (!loan.return_date) return total
    const days = Math.round(
      (Date.parse(loan.return_date.slice(0, 10)) - Date.parse(loan.due_date.slice(0, 10))) /
        86400000,
    )
    return total + Math.max(0, days) * DAILY_FINE_CENTS
  }, 0)
  return {
    fine_balance_cents: balance,
    hold_blocked: balance >= HOLD_LIMIT_CENTS,
    daily_fine_cents: DAILY_FINE_CENTS,
    hold_limit_cents: HOLD_LIMIT_CENTS,
  }
}
