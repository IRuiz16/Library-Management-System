import Status from '../../components/LoanStatus.jsx'
import { formatDate } from '../../utils/dates.js'

export default function LibrarianLoans({ query, setQuery, filteredLoans }) {
  return (
    <section className="history-panel">
      <div className="history-tools">
        <label className="search-label" style={{ width: '100%' }}>
          Search loans
          <input
            type="search"
            placeholder="Title, author, or reader name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <p className="result-count" aria-live="polite">
        {filteredLoans.length} {filteredLoans.length === 1 ? 'loan' : 'loans'} found
      </p>

      <div className="table-scroll">
        <table>
          <caption className="sr-only">Active and past loans</caption>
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
            {filteredLoans.map((loan) => (
              <tr key={loan.reserve_id}>
                <td>
                  <strong>{loan.title}</strong>
                  <small>
                    {loan.author} · {loan.ISBN}
                  </small>
                </td>
                <td>{loan.readerName}</td>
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

      {!filteredLoans.length && <p className="empty-state">No loans match your search.</p>}
    </section>
  )
}
