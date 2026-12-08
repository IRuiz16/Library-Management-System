import { useEffect, useRef, useState } from 'react'
import { createCopy, deleteCopy, getBookCopies, updateCopy } from '../../../api/books.js'

import CopyForm from './CopyForm.jsx'

export default function CopyInventory({ ISBN, onChanged, onBusy }) {
  const [copies, setCopies] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const submitting = useRef(false)
  const mutation = useRef(null)
  useEffect(() => () => mutation.current?.abort(), [])
  useEffect(() => {
    const controller = new AbortController()
    getBookCopies(ISBN, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setCopies(result)
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [ISBN, revision])
  async function save(action) {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    onBusy(true)
    setError('')
    const controller = new AbortController()
    mutation.current = controller
    try {
      await action(controller.signal)
      const updated = await getBookCopies(ISBN, controller.signal)
      if (!controller.signal.aborted) {
        setCopies(updated)
        setRevision((value) => value + 1)
        onChanged('Inventory saved.')
      }
    } catch (err) {
      if (!controller.signal.aborted)
        setError(
          err.name === 'TimeoutError'
            ? 'The request timed out. Reload copies before trying again.'
            : err.message,
        )
    } finally {
      submitting.current = false
      if (!controller.signal.aborted) {
        setBusy(false)
        onBusy(false)
      }
    }
  }
  return (
    <div>
      {error && (
        <p role="alert" className="error-message">
          {error}{' '}
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => {
              setError('')
              setRevision((value) => value + 1)
            }}
          >
            Reload copies
          </button>
        </p>
      )}
      {copies === null ? (
        <p role="status">Loading copies...</p>
      ) : (
        <>
          <p className="muted">
            {copies.length} physical {copies.length === 1 ? 'copy' : 'copies'}. Copies with
            borrowing history cannot be removed.
          </p>
          {copies.map((copy) => (
            <CopyForm
              key={`${copy.copy_id}-${copy.shelf_location}-${copy.copy_condition}`}
              copy={copy}
              busy={busy}
              onSave={(changes) =>
                save((signal) => updateCopy(ISBN, copy.copy_id, changes, signal))
              }
              onDelete={() => save((signal) => deleteCopy(ISBN, copy.copy_id, signal))}
            />
          ))}
          <h3>Add a physical copy</h3>
          <CopyForm
            key={`new-${revision}`}
            busy={busy}
            onSave={(data) => save((signal) => createCopy(ISBN, data, signal))}
          />
        </>
      )}
    </div>
  )
}
