import { useEffect, useRef, useState } from 'react'
import { cancelBookHold, getCatalog, getMyHolds, placeBookHold } from '../api'
import { createDemoCatalog, matchesBook, reservationError } from '../utils/catalog'

function validCatalog(value) {
  return Array.isArray(value) && value.every(book => typeof book.ISBN === 'string' && typeof book.title === 'string' && typeof book.author === 'string' && typeof book.summary === 'string' && Number.isInteger(book.available_copies) && Number.isInteger(book.total_copies) && book.available_copies >= 0 && book.total_copies >= book.available_copies)
}
function validHolds(value) {
  return Array.isArray(value) && value.every(hold => hold && typeof hold.ISBN === 'string' && hold.status === 'WAITING' && hold.hold_id != null && Number.isInteger(hold.queue_position) && hold.queue_position > 0)
}
function Cover({ book }) {
  return <div aria-hidden="true" className={`book-cover ${book.color || 'sage'}`}><span>CHAPTER COLLECTION</span><strong>{book.title}</strong><i /><span>{book.author}</span></div>
}
function Availability({ book }) {
  return <span className={`badge ${book.available_copies ? 'active' : 'overdue'}`}>{book.available_copies ? `${book.available_copies} ${book.available_copies === 1 ? 'copy' : 'copies'} available` : 'No copies available'}</span>
}
function BookDialog({ book, children, onClose }) {
  const dialog = useRef(null)
  const close = useRef(null)
  useEffect(() => {
    const previousFocus = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    close.current?.focus()
    return () => { document.body.style.overflow = overflow; previousFocus?.focus() }
  }, [])
  function keydown(event) {
    if (event.key === 'Escape') onClose()
    if (event.key !== 'Tab') return
    const elements = [...dialog.current.querySelectorAll('button:not(:disabled),[href],input,select,[tabindex="0"]')]
    const first = elements[0], last = elements.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
  return <div className="book-dialog-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <section ref={dialog} className="book-dialog" role="dialog" aria-modal="true" aria-labelledby="book-detail-title" onKeyDown={keydown}>
      <button ref={close} className="dialog-close" onClick={onClose} aria-label="Close book details">Close <span aria-hidden="true">&times;</span></button>
      <div className="book-dialog-intro"><div className="cover-stage"><Cover book={book} /></div><div><span className="eyebrow">{book.genre || 'LIBRARY COLLECTION'}</span><h2 id="book-detail-title">{book.title}</h2><p className="muted">by {book.author}</p><Availability book={book} /></div></div>
      <h3>About this book</h3><p className="book-summary">{book.summary || 'A summary has not been added for this book yet.'}</p>
      <dl className="book-metadata">{[['ISBN', book.ISBN], ['Publisher', book.publisher || 'Not provided'], ['Publication year', book.publication_year || 'Not provided'], ['Genre', book.genre || 'Not provided'], ['Total copies', book.total_copies], ['Available copies', book.available_copies]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {children}
    </section>
  </div>
}

export default function SearchBooks({ demo, visible }) {
  const [books, setBooks] = useState(() => demo ? createDemoCatalog() : [])
  const [holds, setHolds] = useState([])
  const [holdsReady, setHoldsReady] = useState(demo)
  const [query, setQuery] = useState('')
  const [field, setField] = useState('all')
  const [availability, setAvailability] = useState('all')
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(!demo)
  const [pending, setPending] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const submitting = useRef(false)
  const mutation = useRef(null)
  useEffect(() => () => mutation.current?.abort(), [])
  useEffect(() => {
    if (demo || !visible) return
    const controller = new AbortController()
    let current = true
    const timeout = setTimeout(() => controller.abort(), 15000)
    // Schedule loading state with the request rather than during effect setup.
    const catalogRequest = Promise.resolve().then(() => {
      if (!current) return
      setLoading(true)
      setError('')
      setHoldsReady(false)
      return getCatalog(controller.signal)
    }).then(catalog => {
      if (!current) return
      if (!validCatalog(catalog)) throw new Error('The library service returned incomplete catalog data.')
      setBooks(catalog)
    }).catch(err => {
      if (current) setError(controller.signal.aborted ? 'The catalog request timed out. Please try again.' : err.message || 'Unable to load the catalog.')
    }).finally(() => { if (current) setLoading(false) })
    const holdsRequest = getMyHolds(controller.signal).then(reservations => {
      if (!current) return
      if (!validHolds(reservations)) throw new Error('Invalid hold data.')
      setHolds(reservations)
      setHoldsReady(true)
    }).catch(() => {
      if (current) {
        setHolds([])
      }
    })
    Promise.allSettled([catalogRequest, holdsRequest]).finally(() => clearTimeout(timeout))
    return () => { current = false; clearTimeout(timeout); controller.abort() }
  }, [demo, visible, attempt])
  const matches = books.filter(book => matchesBook(book, query, field) && (availability === 'all' || (availability === 'available' ? book.available_copies > 0 : book.available_copies === 0)))
  const isHeld = book => holds.some(hold => hold.ISBN === book.ISBN && hold.status === 'WAITING')
  async function placeHold(book) {
    if (submitting.current || !holdsReady) return
    const problem = reservationError(book, holds)
    if (problem) { setError(problem); return }
    submitting.current = true
    setPending(book.ISBN); setError(''); setNotice('')
    const controller = new AbortController()
    mutation.current = controller
    const timeout = setTimeout(() => controller.abort(), 15000)
    try {
      const hold = demo ? { hold_id: `demo-${book.ISBN}`, ISBN: book.ISBN, status: 'WAITING', queue_position: 1 } : await placeBookHold(book.ISBN, controller.signal)
      if (!validHolds([hold]) || hold.ISBN !== book.ISBN) throw new Error('The hold could not be confirmed. Reload the catalog before trying again.')
      setHolds(current => [...current.filter(item => item.ISBN !== book.ISBN || item.status !== 'WAITING'), hold])
      setNotice(`Hold placed for ${book.title}. Your queue position is ${hold.queue_position}.`)
    } catch (err) {
      setError(err.name === 'AbortError' ? 'The hold request timed out. Reload the catalog to check whether it was saved before retrying.' : err.message || 'Unable to place this hold.')
    } finally { clearTimeout(timeout); setPending(null); submitting.current = false }
  }
  async function cancel(hold) {
    if (submitting.current) return
    submitting.current = true
    setPending(`cancel-${hold.hold_id}`); setError(''); setNotice('')
    const controller = new AbortController()
    mutation.current = controller
    const timeout = setTimeout(() => controller.abort(), 15000)
    try {
      if (!demo) await cancelBookHold(hold.hold_id, controller.signal)
      setHolds(current => current.filter(item => item.hold_id !== hold.hold_id))
      setNotice('Your hold has been cancelled.')
      if (!demo) setAttempt(value => value + 1)
    } catch (err) {
      setError(err.name === 'AbortError' ? 'Cancellation timed out. Reload the catalog to check your holds before retrying.' : err.message || 'Unable to cancel this hold.')
    } finally { clearTimeout(timeout); setPending(null); submitting.current = false }
  }
  function holdButton(book) {
    if (book.available_copies > 0) return <p className="checkout-help">Visit your librarian to borrow an available copy.</p>
    if (!holdsReady) return null
    return <button className="button primary reserve-button" disabled={Boolean(pending) || isHeld(book)} onClick={() => placeHold(book)}>{pending === book.ISBN ? 'Placing hold...' : isHeld(book) ? 'On hold' : 'Place hold'}</button>
  }
  return <section hidden={!visible} aria-label="Search the library catalog">
    <div className="history-panel catalog-tools"><div className="history-tools"><label className="search-label" htmlFor="catalog-query">Search the collection<input id="catalog-query" type="search" placeholder="Enter a title, author, or ISBN" value={query} onChange={event => setQuery(event.target.value)} /></label><label htmlFor="catalog-field">Search by<select id="catalog-field" value={field} onChange={event => setField(event.target.value)}><option value="all">Title, author, or ISBN</option><option value="title">Book title</option><option value="author">Author</option><option value="ISBN">ISBN</option></select></label><label htmlFor="catalog-availability">Availability<select id="catalog-availability" value={availability} onChange={event => setAvailability(event.target.value)}><option value="all">All books</option><option value="available">Available now</option><option value="unavailable">No copies available</option></select></label></div></div>
    {loading && <p role="status" className="empty-state">Loading the library collection...</p>}
    {error && <div role="alert" className="error-message">{error} {!demo && <button className="text-button" onClick={() => setAttempt(value => value + 1)}>Reload catalog</button>}</div>}
    {notice && <p role="status" className="catalog-notice">{notice}</p>}
    {!loading && <><div className="section-heading"><div><h2>Find your next chapter</h2><p className="result-count" aria-live="polite">{matches.length} {matches.length === 1 ? 'book' : 'books'} found</p></div><span className="muted catalog-caption">Select a book to read more</span></div><div className="books-grid catalog-grid">{matches.map(book => <article className="loan-card catalog-card" key={book.ISBN}><button className="cover-stage catalog-cover" onClick={() => setSelected(book)} aria-label={`View details for ${book.title}`}><Cover book={book} /></button><div className="loan-details"><span className="genre">{book.genre || 'Library collection'}</span><h3><button className="book-title-button" onClick={() => setSelected(book)}>{book.title}</button></h3><p className="muted">{book.author}</p><p className="catalog-isbn">ISBN {book.ISBN}</p><div className="catalog-stock"><Availability book={book} /><small>{book.total_copies} total copies</small></div>{holdButton(book)}</div></article>)}</div>{!matches.length && <div className="empty-state"><h3>No books found.</h3><p>Try a different title, author, ISBN, or availability filter.</p><button className="text-button" onClick={() => { setQuery(''); setField('all'); setAvailability('all') }}>Clear search and filters</button></div>}</>}
    {holds.some(hold => hold.status === 'WAITING') && <section className="history-panel my-reservations"><h2>Your holds</h2><p className="muted">Waiting for an available copy. A hold does not check out a book.</p><ul>{holds.filter(hold => hold.status === 'WAITING').map(hold => <li key={hold.hold_id}><strong>{hold.title || books.find(book => book.ISBN === hold.ISBN)?.title || hold.ISBN}</strong><span className="badge soon">Queue position {hold.queue_position}</span><button className="text-button" disabled={Boolean(pending)} onClick={() => cancel(hold)}>{pending === `cancel-${hold.hold_id}` ? 'Cancelling...' : 'Cancel hold'}</button></li>)}</ul></section>}
    {selected && visible && <BookDialog book={selected} onClose={() => setSelected(null)}>{holdButton(selected)}{notice && <p role="status" className="catalog-notice">{notice}</p>}{error && <p role="alert" className="error-message">{error}</p>}</BookDialog>}
  </section>
}
