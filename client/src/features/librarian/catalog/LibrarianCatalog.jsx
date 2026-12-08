import { useEffect, useState } from 'react'
import { searchLibrarianCatalog } from '../../../api/librarian.js'
import ManagementPanel from './ManagementPanel.jsx'

export default function LibrarianCatalog({ demo, initialBooks, query, onQueryChange, onChanged }) {
  const [books, setBooks] = useState(initialBooks)
  const [loading, setLoading] = useState(!demo)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [panel, setPanel] = useState(null)
  useEffect(() => {
    if (demo) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setLoading(true)
      setError('')
      searchLibrarianCatalog(
        query,
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      )
        .then((result) => {
          if (!controller.signal.aborted) setBooks(result)
        })
        .catch((err) => {
          if (!controller.signal.aborted) setError(err.message)
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [demo, query, revision])
  function changed(message) {
    setNotice(message)
    setRevision((value) => value + 1)
    onChanged()
  }
  const value = query.toLowerCase()
  const matches = demo
    ? initialBooks.filter((book) =>
        `${book.title} ${book.author} ${book.ISBN} ${book.genre}`.toLowerCase().includes(value),
      )
    : books
  return (
    <section className="history-panel">
      <div className="catalog-management-tools">
        <label className="search-label" htmlFor="librarian-catalog-search">
          Search catalog
          <input
            id="librarian-catalog-search"
            type="search"
            placeholder="Title, author, ISBN, or genre"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </label>
        <button
          className="button primary"
          disabled={demo}
          onClick={() => setPanel({ mode: 'create', book: null })}
        >
          Add book
        </button>
      </div>
      {demo && (
        <p className="muted">Sign in as a librarian to add, edit, or remove books and copies.</p>
      )}
      {error && (
        <p role="alert" className="error-message">
          {error}{' '}
          <button className="text-button" onClick={() => setRevision((value) => value + 1)}>
            Reload catalog
          </button>
        </p>
      )}
      {notice && (
        <p role="status" className="catalog-notice">
          {notice}
        </p>
      )}
      {loading && <p role="status">Loading catalog...</p>}
      <p className="result-count" aria-live="polite">
        {matches.length} {matches.length === 1 ? 'title' : 'titles'} found
      </p>
      <div className="table-scroll">
        <table>
          <caption className="sr-only">Library catalog inventory</caption>
          <thead>
            <tr>
              <th scope="col">Title &amp; Author</th>
              <th scope="col">ISBN</th>
              <th scope="col">Genre</th>
              <th scope="col">Copies Available</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((book) => (
              <tr key={book.ISBN}>
                <td>
                  <strong>{book.title}</strong>
                  <small>{book.author}</small>
                </td>
                <td>{book.ISBN}</td>
                <td>{book.genre}</td>
                <td>
                  {book.copiesAvailable} / {book.copiesTotal} available
                </td>
                <td>
                  <div className="inventory-actions">
                    {[
                      ['edit', 'Edit'],
                      ['copies', 'Manage copies'],
                      ['delete', 'Delete'],
                    ].map(([mode, label]) => (
                      <button
                        key={mode}
                        className="text-button"
                        disabled={demo}
                        aria-label={`${label}: ${book.title}`}
                        onClick={() => setPanel({ mode, book })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && !error && !matches.length && (
        <p className="empty-state">No books match your search.</p>
      )}
      {panel && (
        <ManagementPanel
          key={`${panel.mode}-${panel.book?.ISBN || 'new'}`}
          {...panel}
          onClose={() => setPanel(null)}
          onChanged={changed}
        />
      )}
    </section>
  )
}
