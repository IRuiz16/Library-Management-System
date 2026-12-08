import { useEffect, useState } from 'react'
import { getAccount } from '../../api/auth.js'
import { demoFines } from '../../utils/fines.js'
import { payDemoFines } from '../../api/reader.js'

export default function useReaderAccount(initialAccount, { demo, refreshKey }) {
  const [account, setAccount] = useState(() =>
    demo
      ? {
          ...initialAccount,
          reader: { ...initialAccount.reader, ...demoFines(initialAccount.loans) },
        }
      : initialAccount,
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (demo) return
    const controller = new AbortController()
    let current = true
    const timeout = setTimeout(() => controller.abort(), 15000)
    Promise.resolve().then(async () => {
      if (!current) return
      setLoading(true)
      setError('')
      try {
        const updated = await getAccount(controller.signal)
        if (current) setAccount(updated)
      } catch {
        if (current) setError('Unable to refresh your account. Please try again.')
      } finally {
        clearTimeout(timeout)
        if (current) setLoading(false)
      }
    })
    return () => {
      current = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [demo, refreshKey, attempt])

  async function payFines(amountCents, paymentId) {
    if (demo && amountCents !== account.reader.fine_balance_cents)
      throw new Error('Your balance changed. Close this form and try again.')
    const receipt = demo
      ? { paid_cents: amountCents, fine_balance_cents: 0, hold_blocked: false, demo: true }
      : await payDemoFines(amountCents, paymentId)
    setAccount((current) => ({
      ...current,
      reader: {
        ...current.reader,
        fine_balance_cents: receipt.fine_balance_cents,
        hold_blocked: receipt.hold_blocked,
      },
    }))
    return receipt
  }

  return { ...account, loading, error, payFines, reload: () => setAttempt((value) => value + 1) }
}
