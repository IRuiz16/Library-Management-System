import { useEffect, useRef } from 'react'
import Cover from '../../components/BookCover.jsx'
import Availability from './BookAvailability.jsx'

export default function BookDialog({ book, children, onClose }) {
  const dialog = useRef(null)
  const close = useRef(null)
  useEffect(() => {
    const previousFocus = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    close.current?.focus()
    return () => {
      document.body.style.overflow = overflow
      previousFocus?.focus()
    }
  }, [])
  function keydown(event) {
    if (event.key === 'Escape') onClose()
    if (event.key !== 'Tab') return
    const elements = [
      ...dialog.current.querySelectorAll(
        'button:not(:disabled),[href],input,select,[tabindex="0"]',
      ),
    ]
    const first = elements[0],
      last = elements.at(-1)
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }
  return (
    <div
      className="book-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={dialog}
        className="book-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-detail-title"
        onKeyDown={keydown}
      >
        <button
          ref={close}
          className="dialog-close"
          onClick={onClose}
          aria-label="Close book details"
        >
          Close <span aria-hidden="true">&times;</span>
        </button>
        <div className="book-dialog-intro">
          <div className="cover-stage">
            <Cover book={book} />
          </div>
          <div>
            <span className="eyebrow">{book.genre || 'LIBRARY COLLECTION'}</span>
            <h2 id="book-detail-title">{book.title}</h2>
            <p className="muted">by {book.author}</p>
            <Availability book={book} />
          </div>
        </div>
        <h3>About this book</h3>
        <p className="book-summary">
          {book.summary || 'A summary has not been added for this book yet.'}
        </p>
        <dl className="book-metadata">
          {[
            ['ISBN', book.ISBN],
            ['Publisher', book.publisher || 'Not provided'],
            ['Publication year', book.publication_year || 'Not provided'],
            ['Genre', book.genre || 'Not provided'],
            ['Total copies', book.total_copies],
            ['Available copies', book.available_copies],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {children}
      </section>
    </div>
  )
}
