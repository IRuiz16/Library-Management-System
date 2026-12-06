import { useEffect, useState } from 'react'
import Status from '../../components/LoanStatus.jsx'
import { formatDate } from '../../utils/dates.js'
import { formatMoney } from '../../utils/fines.js'
import { checkoutBook, getAvailableCopies, returnBook } from '../../api/librarian.js'

export default function LibrarianLoans({
  query,
  setQuery,
  filteredLoans,
  readers = [],
  catalog = [],
  demo,
  onChanged,
}) {
  const [selectedReader, setSelectedReader] = useState('')
  const [selectedISBN, setSelectedISBN] = useState('')
  const [selectedCopy, setSelectedCopy] = useState('')
  const [availableCopies, setAvailableCopies] = useState([])
  const [loadingCopies, setLoadingCopies] = useState(false)
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [returningId, setReturningId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // Load available physical copies when a book is selected
  useEffect(() => {
    if (!selectedISBN || demo) return

    const controller = new AbortController()

    async function loadCopies() {
      try {
        const copies = await getAvailableCopies(selectedISBN, controller.signal)

        if (!controller.signal.aborted) {
          setAvailableCopies(copies)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load available copies.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingCopies(false)
        }
      }
    }

    loadCopies()

    return () => controller.abort()
  }, [selectedISBN, demo, catalog])

  async function handleCheckout(e) {
    e.preventDefault()
    setError('')
    setMessage('')

    if (!selectedReader || !selectedISBN || !selectedCopy) {
      setError('Please select a reader, book, and available copy.')
      return
    }

    setCheckoutBusy(true)

    try {
      await checkoutBook(Number(selectedReader), Number(selectedCopy))

      setMessage('Book checked out successfully.')
      setSelectedReader('')
      setSelectedISBN('')
      setSelectedCopy('')
      setAvailableCopies([])

      await onChanged()
    } catch (err) {
      setError(err.message || 'Unable to check out this book.')
    } finally {
      setCheckoutBusy(false)
    }
  }

  async function handleReturn(reserveId) {
    if (!window.confirm('Are you sure you want to mark this book as returned?')) {
      return
    }

    setReturningId(reserveId)
    setError('')
    setMessage('')

    try {
      const returned = await returnBook(reserveId)
      setMessage(
        `Book returned successfully.${
          returned.fine_cents > 0 ? ` Fine assessed: ${formatMoney(returned.fine_cents)}.` : ''
        }`,
      )
      await onChanged()
    } catch (err) {
      setError(err.message || 'Unable to return this book.')
    } finally {
      setReturningId(null)
    }
  }

  return (
    <section className="history-panel">
      {!demo && (
        <div className="checkout-section">
          <h2>Check Out a Book</h2>
          <p className="muted">
            Select a registered reader and an available book copy. The loan period is 14 days.
          </p>

          <form onSubmit={handleCheckout}>
            <div className="history-tools">
              <label className="search-label">
                Reader
                <select
                  id="checkout-reader"
                  value={selectedReader}
                  onChange={(e) => setSelectedReader(e.target.value)}
                  required
                >
                  <option value="">Select a reader</option>
                  {readers.map((reader) => (
                    <option key={reader.reader_id} value={reader.reader_id}>
                      {reader.name} (ID: {reader.reader_id})
                    </option>
                  ))}
                </select>
              </label>

              <label className="search-label">
                Book
                <select
                  id="checkout-book"
                  value={selectedISBN}
                  onChange={(e) => {
                    setSelectedISBN(e.target.value)
                    setSelectedCopy('')
                    setAvailableCopies([])
                    setLoadingCopies(Boolean(e.target.value))
                    setError('')
                  }}
                  required
                >
                  <option value="">Select a book</option>
                  {catalog
                    .filter((book) => Number(book.copiesAvailable) > 0)
                    .map((book) => (
                      <option key={book.ISBN} value={book.ISBN}>
                        {book.title} ({book.copiesAvailable} available)
                      </option>
                    ))}
                </select>
              </label>

              <label className="search-label">
                Available Copy
                <select
                  id="checkout-copy"
                  value={selectedCopy}
                  onChange={(e) => setSelectedCopy(e.target.value)}
                  disabled={!selectedISBN || loadingCopies || !availableCopies.length}
                  required
                >
                  <option value="">
                    {loadingCopies
                      ? 'Loading copies...'
                      : !selectedISBN
                        ? 'Select a book first'
                        : availableCopies.length
                          ? 'Select a copy'
                          : 'No copies available'}
                  </option>
                  {availableCopies.map((copy) => (
                    <option key={copy.copy_id} value={copy.copy_id}>
                      Copy #{copy.copy_id} · Shelf: {copy.shelf_location}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="submit"
                className="button"
                disabled={
                  checkoutBusy || loadingCopies || !selectedReader || !selectedISBN || !selectedCopy
                }
              >
                {checkoutBusy ? 'Checking out...' : 'Check Out'}
              </button>
            </div>
          </form>

          <hr />
        </div>
      )}

      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="success-message">
          {message}
        </p>
      )}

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
              {!demo && <th scope="col">Action</th>}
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
                {!demo && (
                  <td>
                    {!loan.return_date && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => handleReturn(loan.reserve_id)}
                        disabled={returningId !== null}
                      >
                        {returningId === loan.reserve_id ? 'Returning...' : 'Return'}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!filteredLoans.length && <p className="empty-state">No loans match your search.</p>}
    </section>
  )
}
