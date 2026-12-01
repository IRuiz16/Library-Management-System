import Status from '../../components/LoanStatus.jsx'
import { formatDate } from '../../utils/dates.js'

export default function ReaderLoans({ query, setQuery, showHistory, setShowHistory, matches }) {
  return (
    <section className="history-panel">
      <div className="history-tools">
        <label className="search-label">
          Search your loans
          <input
            type="search"
            placeholder="Title, author, or ISBN"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="history-toggle">
          <input
            type="checkbox"
            checked={showHistory}
            onChange={(e) => setShowHistory(e.target.checked)}
          />
          Show history
        </label>
      </div>
      <p className="result-count" aria-live="polite">
        {matches.length} {showHistory ? '' : 'current '}
        {matches.length === 1 ? 'loan' : 'loans'} found
      </p>
      <div className="table-scroll">
        <table>
          <caption className="sr-only">
            {showHistory ? 'Current loans and borrowing history' : 'Your current loans'}
          </caption>
          <thead>
            <tr>
              <th scope="col">Book</th>
              <th scope="col">Checked out</th>
              <th scope="col">Due date</th>
              {showHistory && <th scope="col">Returned</th>}
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((loan) => (
              <tr key={loan.reserve_id}>
                <td>
                  <strong>{loan.title}</strong>
                  <small>
                    {loan.author} · {loan.ISBN}
                  </small>
                </td>
                <td>{formatDate(loan.reserve_date)}</td>
                <td>{formatDate(loan.due_date)}</td>
                {showHistory && <td>{loan.return_date ? formatDate(loan.return_date) : '—'}</td>}
                <td>
                  <Status loan={loan} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!matches.length && (
        <p className="empty-state">
          {query
            ? 'No loans match your search. Try another title, author, or ISBN.'
            : showHistory
              ? 'You have no loans yet.'
              : 'You have no current loans. Select Show history to see past checkouts.'}
        </p>
      )}
    </section>
  )
}
