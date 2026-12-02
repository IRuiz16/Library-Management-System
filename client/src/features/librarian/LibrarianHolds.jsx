import { useState } from 'react'
import { formatDate } from '../../utils/dates.js'

export default function LibrarianHolds({ query, setQuery, filteredHolds }) {
  const [showAll, setShowAll] = useState(false)

  return (
    <section className="history-panel">
      <div className="history-tools">
        <label className="search-label" style={{ width: '100%' }}>
          Search holds
          <input
            type="search"
            placeholder="Book title, reader name, or reader ID"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <p className="result-count" aria-live="polite">
        {filteredHolds.length}{' '}
        {filteredHolds.length === 1 ? 'active hold' : 'active holds'} found
      </p>

      <div className="table-scroll">
        <table>
          <caption className="sr-only">Active book holds</caption>
          <thead>
            <tr>
              <th scope="col">Book</th>
              <th scope="col">Reader</th>
              <th scope="col">Hold placed</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {filteredHolds.map((hold) => (
              <tr key={hold.hold_id}>
                <td>
                  <strong>{hold.title}</strong>
                  <small>{hold.ISBN}</small>
                </td>
                <td>
                  {hold.readerName}
                  <small>
                    Reader ID: {hold.reader_id}
                  </small>
                </td>
                <td>{formatDate(hold.created_at)}</td>
                <td>
                  <span className="reader-tag">Waiting</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!filteredHolds.length && (
        <p className="empty-state">No active holds found.</p>
      )}
    </section>
  )
}