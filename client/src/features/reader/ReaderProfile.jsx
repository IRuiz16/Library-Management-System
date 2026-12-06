import { useState } from 'react'
import { formatMoney } from '../../utils/fines.js'
import FeePaymentForm from './FeePaymentForm.jsx'

export default function ReaderProfile({ reader, loading, error, onReload, onPay }) {
  const [paymentAmount, setPaymentAmount] = useState(null)
  const balance = reader.fine_balance_cents
  return (
    <section className="profile-panel">
      <div className="profile-intro">
        <span className="avatar large">{reader.name[0]}</span>
        <div className="profile-name-and-fines">
          <h2>{reader.name}</h2>
          <span className={`badge ${reader.hold_blocked ? 'overdue' : 'active'}`}>
            Fines: {Number.isInteger(balance) ? formatMoney(balance) : 'Unavailable'}
          </span>
        </div>
        <p className="muted">Library reader #{reader.reader_id}</p>
      </div>
      {loading && <p role="status">Updating your balance...</p>}
      {error && (
        <p role="alert" className="error-message">
          {error}{' '}
          <button className="text-button" onClick={onReload}>
            Retry account
          </button>
        </p>
      )}
      <section className="profile-fees" aria-label="Library fees">
        <h3>Library fees</h3>
        <p className="muted">
          Overdue returns cost $0.25 per day after the due date. Fines are assessed when a book is
          returned.
        </p>
        {reader.hold_blocked && (
          <p className="error-message">
            Your fines are $5.00 or more, so you cannot place new holds. Existing holds are kept.
          </p>
        )}
        <button
          className="button primary"
          onClick={() => setPaymentAmount(balance)}
          disabled={!Number.isInteger(balance) || balance === 0 || loading || Boolean(error)}
        >
          Pay fees online (demo)
        </button>
        {balance === 0 && <p className="muted">You have no outstanding fines.</p>}
      </section>
      {paymentAmount !== null && (
        <FeePaymentForm
          amountCents={paymentAmount}
          onPay={onPay}
          onReload={onReload}
          onClose={() => setPaymentAmount(null)}
        />
      )}
      <dl>
        {[
          ['Full name', reader.name],
          ['Email address', reader.email],
          ['Phone number', reader.phone_no],
          ['Address', reader.address],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || 'Not provided'}</dd>
          </div>
        ))}
      </dl>
      <p className="profile-help">
        Need to update your details? Ask your librarian to update your member record.
      </p>
    </section>
  )
}
