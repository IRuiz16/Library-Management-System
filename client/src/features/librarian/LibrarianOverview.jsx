import Status from '../../components/LoanStatus.jsx'
import { formatDate } from '../../utils/dates.js'

export default function LibrarianOverview({ stats, overdueLoans, loans, changePage }) {
  return (
    <>
      <div className="stats-grid">
        {[
          ['Total catalog books', stats.totalBooks ?? 0, 'Cataloged titles', '01'],
          ['Active circulations', stats.activeLoans ?? 0, 'Books currently checked out', '02'],
          [
            'Overdue notices',
            stats.overdueLoans ?? 0,
            stats.overdueLoans > 0 ? 'Require follow-up' : 'All items returned on time',
            '03',
          ],
        ].map(([label, value, note, number]) => (
          <section className="stat-card" key={label}>
            <div>
              <span>{label}</span>
              <span className="stat-number">{number}</span>
            </div>
            <strong>{String(value).padStart(2, '0')}</strong>
            <small>{note}</small>
          </section>
        ))}
      </div>

      {overdueLoans.length > 0 && (
        <div className="return-notice">
          <span className="notice-icon" aria-hidden="true">
            !
          </span>
          <div>
            <strong>Attention required for overdue items.</strong>
            <p>
              {overdueLoans.length} {overdueLoans.length === 1 ? 'loan is' : 'loans are'} past due.
              Review circulation records for follow-up.
            </p>
          </div>
          <button className="text-button" onClick={() => changePage('Active Loans')}>
            View active loans →
          </button>
        </div>
      )}

      <section className="section-heading">
        <div>
          <h2>
            Recent circulations <span>{loans.length}</span>
          </h2>
          <p className="muted">Latest checkouts and returns processed across the branch.</p>
        </div>
        <button className="text-button" onClick={() => changePage('Active Loans')}>
          View all loans ↗
        </button>
      </section>

      <div className="history-panel">
        <div className="table-scroll">
          <table>
            <caption className="sr-only">Recent circulations</caption>
            <thead>
              <tr>
                <th scope="col">Book</th>
                <th scope="col">Reader</th>
                <th scope="col">Checked out</th>
                <th scope="col">Due date</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {loans.slice(0, 5).map((loan) => (
                <tr key={loan.reserve_id}>
                  <td>
                    <strong>{loan.title}</strong>
                    <small>
                      {loan.author} · {loan.ISBN}
                    </small>
                  </td>
                  <td>
                    {loan.readerName} (#{loan.readerId})
                  </td>
                  <td>{formatDate(loan.reserve_date)}</td>
                  <td>{formatDate(loan.due_date)}</td>
                  <td>
                    <Status loan={loan} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loans.length && <p className="empty-state">No circulation records found.</p>}
      </div>
    </>
  )
}
