import { useState } from 'react'
import Status from '../../components/LoanStatus.jsx'
import { formatDate } from '../../utils/dates.js'
import { BOOK_FILTERS, filterReaderBooks, readerBookRecords } from './readerBooks.js'

const emptyMessages = {
  all: 'You have no books yet. Search the collection to find your next read.',
  current: 'You have no current loans.',
  holds: 'You have no books on hold.',
  history: 'You have no book history yet.',
  overdue: 'You have no overdue books.',
}

function displayDate(value) {
  return value ? formatDate(value.slice(0, 10)) : '—'
}

export default function ReaderBooks({ loans, catalog, loanLoading, loanError, onReloadLoans }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const { holds, holdsLoading, holdsError, pending, cancel, notice, error, reload } = catalog
  const matches = filterReaderBooks(readerBookRecords(loans, holds), filter, query)
  const loading = loanLoading || holdsLoading

  return (
    <section className="history-panel" aria-label="Your books">
      <div className="history-tools">
        <label className="search-label" htmlFor="reader-books-query">
          Search your books
          <input
            id="reader-books-query"
            type="search"
            placeholder="Title, author, or ISBN"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label htmlFor="reader-books-filter">
          Show
          <select
            id="reader-books-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            {BOOK_FILTERS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loading && <p role="status">Updating your books...</p>}
      {loanError && (
        <p role="alert" className="error-message">
          {loanError}{' '}
          <button className="text-button" onClick={onReloadLoans}>
            Retry loans
          </button>
        </p>
      )}
      {holdsError && (
        <p role="alert" className="error-message">
          {holdsError}{' '}
          <button className="text-button" onClick={reload}>
            Retry holds
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="catalog-notice">
          {notice}
        </p>
      )}
      <p className="result-count" aria-live="polite">
        {matches.length} {matches.length === 1 ? 'record' : 'records'} found
      </p>
      <div className="table-scroll">
        <table>
          <caption className="sr-only">
            Your books: {BOOK_FILTERS.find(([value]) => value === filter)[1]}
          </caption>
          <thead>
            <tr>
              <th scope="col">Book</th>
              <th scope="col">Activity</th>
              <th scope="col">Date</th>
              <th scope="col">Due date</th>
              <th scope="col">Returned</th>
              <th scope="col">Status</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((record) => (
              <tr key={record.key}>
                <td>
                  <strong>{record.title || record.ISBN}</strong>
                  <small>{[record.author, record.ISBN].filter(Boolean).join(' · ')}</small>
                </td>
                <td>{record.kind === 'loan' ? 'Checkout' : 'Hold placed'}</td>
                <td>
                  {displayDate(record.kind === 'loan' ? record.reserve_date : record.created_at)}
                </td>
                <td>{displayDate(record.due_date)}</td>
                <td>{displayDate(record.return_date)}</td>
                <td>
                  {record.kind === 'loan' ? (
                    <Status loan={record} />
                  ) : (
                    <>
                      <span
                        className={`badge ${record.status === 'WAITING' ? 'soon' : 'returned'}`}
                      >
                        {record.status === 'WAITING'
                          ? 'On hold'
                          : record.status === 'CANCELLED'
                            ? 'Hold cancelled'
                            : 'Hold fulfilled'}
                      </span>
                      {record.status === 'WAITING' && (
                        <small>Queue position {record.queue_position}</small>
                      )}
                    </>
                  )}
                </td>
                <td>
                  {record.kind === 'hold' && record.status === 'WAITING' && (
                    <button
                      className="text-button"
                      disabled={Boolean(pending) || holdsLoading || Boolean(holdsError)}
                      aria-label={`Cancel hold for ${record.title || record.ISBN}`}
                      onClick={() => cancel(record)}
                    >
                      {pending === `cancel-${record.hold_id}` ? 'Cancelling...' : 'Cancel hold'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!matches.length && !loading && !loanError && !holdsError && (
        <p className="empty-state">
          {query.trim()
            ? 'No books match your search. Try another title, author, or ISBN.'
            : emptyMessages[filter]}
        </p>
      )}
    </section>
  )
}
