import { useState } from 'react'
import Cover from '../../components/BookCover.jsx'
import Availability from './BookAvailability.jsx'
import BookDialog from './BookDetailsDialog.jsx'
import HoldButton from './HoldButton.jsx'
import { matchesBook } from '../../utils/catalog.js'

export default function SearchBooks({
  demo,
  visible,
  catalog,
  onViewBooks,
  onViewProfile,
  reader,
}) {
  const { books, holds, holdsReady, loading, pending, error, notice, isHeld, placeHold, reload } =
    catalog
  const [query, setQuery] = useState('')
  const [field, setField] = useState('all')
  const [availability, setAvailability] = useState('all')
  const [selected, setSelected] = useState(null)
  const matches = books.filter(
    (book) =>
      matchesBook(book, query, field) &&
      (availability === 'all' ||
        (availability === 'available' ? book.available_copies > 0 : book.available_copies === 0)),
  )
  return (
    <section hidden={!visible} aria-label="Search the library catalog">
      {reader.hold_blocked && (
        <p className="catalog-notice" role="status">
          New holds are unavailable while your fines are $5.00 or more.{' '}
          <button className="text-button" onClick={onViewProfile}>
            View fees
          </button>
        </p>
      )}
      <div className="history-panel catalog-tools">
        <div className="history-tools">
          <label className="search-label" htmlFor="catalog-query">
            Search the collection
            <input
              id="catalog-query"
              type="search"
              placeholder="Enter a title, author, or ISBN"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label htmlFor="catalog-field">
            Search by
            <select
              id="catalog-field"
              value={field}
              onChange={(event) => setField(event.target.value)}
            >
              <option value="all">Title, author, or ISBN</option>
              <option value="title">Book title</option>
              <option value="author">Author</option>
              <option value="ISBN">ISBN</option>
            </select>
          </label>
          <label htmlFor="catalog-availability">
            Availability
            <select
              id="catalog-availability"
              value={availability}
              onChange={(event) => setAvailability(event.target.value)}
            >
              <option value="all">All books</option>
              <option value="available">Available now</option>
              <option value="unavailable">No copies available</option>
            </select>
          </label>
        </div>
      </div>
      {loading && (
        <p role="status" className="empty-state">
          Loading the library collection...
        </p>
      )}
      {error && (
        <div role="alert" className="error-message">
          {error}{' '}
          {!demo && (
            <button className="text-button" onClick={reload}>
              Reload catalog
            </button>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="catalog-notice">
          {notice}
        </p>
      )}
      {!loading && (
        <>
          <div className="section-heading">
            <div>
              <h2>Find your next chapter</h2>
              <p className="result-count" aria-live="polite">
                {matches.length} {matches.length === 1 ? 'book' : 'books'} found
              </p>
            </div>
            <span className="muted catalog-caption">Select a book to read more</span>
          </div>
          <div className="books-grid catalog-grid">
            {matches.map((book) => (
              <article className="loan-card catalog-card" key={book.ISBN}>
                <button
                  className="cover-stage catalog-cover"
                  onClick={() => setSelected(book)}
                  aria-label={`View details for ${book.title}`}
                >
                  <Cover book={book} />
                </button>
                <div className="loan-details">
                  <span className="genre">{book.genre || 'Library collection'}</span>
                  <h3>
                    <button className="book-title-button" onClick={() => setSelected(book)}>
                      {book.title}
                    </button>
                  </h3>
                  <p className="muted">{book.author}</p>
                  <p className="catalog-isbn">ISBN {book.ISBN}</p>
                  <div className="catalog-stock">
                    <Availability book={book} />
                    <small>{book.total_copies} total copies</small>
                  </div>
                  {
                    <HoldButton
                      book={book}
                      holdsReady={holdsReady}
                      pending={pending}
                      isHeld={isHeld(book)}
                      onPlaceHold={placeHold}
                      holdBlocked={reader.hold_blocked}
                    />
                  }
                </div>
              </article>
            ))}
          </div>
          {!matches.length && (
            <div className="empty-state">
              <h3>No books found.</h3>
              <p>Try a different title, author, ISBN, or availability filter.</p>
              <button
                className="text-button"
                onClick={() => {
                  setQuery('')
                  setField('all')
                  setAvailability('all')
                }}
              >
                Clear search and filters
              </button>
            </div>
          )}
        </>
      )}
      {holds.some((hold) => hold.status === 'WAITING') && (
        <p className="catalog-notice">
          Your holds are waiting for an available copy.{' '}
          <button className="text-button" onClick={onViewBooks}>
            View your books
          </button>
        </p>
      )}
      {selected && visible && (
        <BookDialog book={selected} onClose={() => setSelected(null)}>
          {
            <HoldButton
              book={selected}
              holdsReady={holdsReady}
              pending={pending}
              isHeld={isHeld(selected)}
              onPlaceHold={placeHold}
              holdBlocked={reader.hold_blocked}
            />
          }
          {notice && (
            <p role="status" className="catalog-notice">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="error-message">
              {error}
            </p>
          )}
        </BookDialog>
      )}
    </section>
  )
}
