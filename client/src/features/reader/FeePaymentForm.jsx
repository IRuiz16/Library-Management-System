import { useRef, useState } from 'react'
import { formatMoney } from '../../utils/fines.js'

// Fictional fields are display-only; the request contains only amount and a retry ID.
export default function FeePaymentForm({ amountCents, onPay, onClose, onReload }) {
  const [paymentId] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const fields = [
    ['Cardholder name', 'Alex Example'],
    ['Card number', '4242 4242 4242 4242'],
    ['Expiration (MM/YY)', '12/30'],
    ['Security code (CVV)', '123'],
    ['Billing address', '123 Example Street'],
    ['City', 'Example City'],
    ['State', 'IL'],
    ['ZIP code', '00000'],
  ]

  async function submit(event) {
    event.preventDefault()
    if (submitting.current || receipt) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      setReceipt(await onPay(amountCents, paymentId))
    } catch (err) {
      setError(err.message || 'Payment could not be confirmed. Retry to check the same payment.')
      if (err.status === 409) onReload()
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <section className="fee-payment-demo" aria-labelledby="payment-demo-title">
      <h3 id="payment-demo-title">Online fee payment (demo)</h3>
      <p className="muted">
        Default fictional details are filled in below. Submitting applies the displayed amount to
        your library fines as a simulated payment. No real money is charged, and no card or billing
        details are saved.
      </p>
      <form autoComplete="off" onSubmit={submit}>
        <label>
          Amount (USD)
          <input readOnly value={formatMoney(amountCents)} />
        </label>
        <div className="payment-fields">
          {fields.map(([label, value]) => (
            <label key={label}>
              {label}
              <input readOnly value={value} />
            </label>
          ))}
        </div>
        <div className="payment-actions">
          <button type="submit" className="button primary" disabled={busy || Boolean(receipt)}>
            {busy ? 'Applying payment...' : `Pay ${formatMoney(amountCents)} (demo)`}
          </button>
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            Close payment
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {receipt && (
        <p role="status" className="catalog-notice">
          Demo payment of {formatMoney(receipt.paid_cents)} applied. Remaining fines:{' '}
          {formatMoney(receipt.fine_balance_cents)}. No real money was charged.
        </p>
      )}
    </section>
  )
}
