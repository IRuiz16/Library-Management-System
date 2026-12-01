import { useEffect, useRef, useState } from 'react'
import { createBook, deleteBook, getBook, getBookOptions, updateBook } from '../../../api/books.js'
import BookForm from './BookForm.jsx'
import CopyInventory from './CopyInventory.jsx'
import InventoryDialog from './InventoryDialog.jsx'

export default function ManagementPanel({ mode, book, onClose, onChanged }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const mutation = useRef(null)
  useEffect(() => () => mutation.current?.abort(), [])
  useEffect(() => {
    if (mode !== 'create' && mode !== 'edit') return
    const controller = new AbortController()
    Promise.all([
      getBookOptions(controller.signal),
      mode === 'edit' ? getBook(book.ISBN, controller.signal) : null,
    ])
      .then(([options, details]) => {
        if (!controller.signal.aborted) setData({ options, book: details })
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [mode, book])
  async function save(action, message) {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    const controller = new AbortController()
    mutation.current = controller
    try {
      await action(controller.signal)
      if (!controller.signal.aborted) {
        onChanged(message)
        onClose()
      }
    } catch (err) {
      if (!controller.signal.aborted)
        setError(
          err.name === 'TimeoutError'
            ? 'The request timed out. Reload the catalog before trying again.'
            : err.message,
        )
    } finally {
      submitting.current = false
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  const title =
    mode === 'create'
      ? 'Add book'
      : mode === 'edit'
        ? 'Edit book'
        : mode === 'copies'
          ? `Copies: ${book.title}`
          : 'Delete book'
  return (
    <InventoryDialog title={title} busy={busy} onClose={onClose}>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {(mode === 'create' || mode === 'edit') &&
        (data ? (
          <BookForm
            book={data.book}
            options={data.options}
            busy={busy}
            onSave={(payload) =>
              save(
                (signal) =>
                  mode === 'create'
                    ? createBook(payload, signal)
                    : updateBook(book.ISBN, payload, signal),
                mode === 'create' ? 'Book added with one available copy.' : 'Book updated.',
              )
            }
          />
        ) : (
          !error && <p role="status">Loading book information...</p>
        ))}
      {mode === 'copies' && (
        <CopyInventory ISBN={book.ISBN} onChanged={onChanged} onBusy={setBusy} />
      )}
      {mode === 'delete' && (
        <>
          <p>
            Delete <strong>{book.title}</strong> from the catalog?
          </p>
          <p className="muted">
            Titles with physical copies, loans, reports, or holds must be retained.
          </p>
          <div className="inventory-actions">
            <button
              className="button danger"
              disabled={busy}
              onClick={() => save((signal) => deleteBook(book.ISBN, signal), 'Book deleted.')}
            >
              {busy ? 'Deleting...' : 'Delete title'}
            </button>
            <button className="button secondary" disabled={busy} onClick={onClose}>
              Cancel
            </button>
          </div>
        </>
      )}
    </InventoryDialog>
  )
}
