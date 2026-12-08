
import { useEffect, useRef, useState } from 'react'
import { getCatalog } from '../../api/books.js'
import { cancelBookHold, getMyHolds, placeBookHold } from '../../api/holds.js'
import { createDemoCatalog } from '../../data/demoCatalog.js'
import { reservationError } from '../../utils/catalog.js'
import { daysFromToday } from '../../utils/dates.js'
import { validCatalog, validHolds } from './catalogValidation.js'

const REQUEST_TIMEOUT = 15000

export default function useCatalog({
  demo,
  visible,
  refreshKey,
  loadCatalog = true,
  holdBlocked = false,
}) {
  const [books, setBooks] = useState(() =>
    demo ? createDemoCatalog() : [],
  )
  const [holds, setHolds] = useState([])
  const [holdsReady, setHoldsReady] = useState(demo)
  const [holdsLoading, setHoldsLoading] = useState(!demo)
  const [holdsError, setHoldsError] = useState('')
  const [loading, setLoading] = useState(!demo)
  const [pending, setPending] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)

  const submitting = useRef(false)
  const mutation = useRef(null)

  useEffect(() => {
    return () => mutation.current?.abort()
  }, [])

  // Load catalog and reader holds.
  useEffect(() => {
    if (demo || !visible) return

    const controller = new AbortController()
    let current = true

    const timeout = setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT,
    )

    const catalogRequest = Promise.resolve()
      .then(() => {
        if (!current) return

        setLoading(loadCatalog)
        setError('')
        setHoldsReady(false)
        setHoldsLoading(true)
        setHoldsError('')

        return loadCatalog
          ? getCatalog(controller.signal)
          : null
      })
      .then((catalog) => {
        if (!current || !loadCatalog) return

        if (!validCatalog(catalog)) {
          throw new Error(
            'The library service returned incomplete catalog data.',
          )
        }

        setBooks(catalog)
      })
      .catch((err) => {
        if (!current) return

        setError(
          controller.signal.aborted
            ? 'The catalog request timed out. Please try again.'
            : err.message || 'Unable to load the catalog.',
        )
      })
      .finally(() => {
        if (current) setLoading(false)
      })

    const holdsRequest = getMyHolds(controller.signal, true)
      .then((reservations) => {
        if (!current) return

        if (!validHolds(reservations)) {
          throw new Error('Invalid hold data.')
        }

        setHolds(reservations)
        setHoldsReady(true)
      })
      .catch(() => {
        if (!current) return

        setHoldsError(
          'Unable to refresh your holds. Please try again.',
        )
      })
      .finally(() => {
        if (current) setHoldsLoading(false)
      })

    Promise.allSettled([
      catalogRequest,
      holdsRequest,
    ]).finally(() => clearTimeout(timeout))

    return () => {
      current = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [demo, visible, refreshKey, loadCatalog, attempt])

  // Check whether a book already has an active hold.
  function isHeld(book) {
    return holds.some(
      (hold) =>
        hold.ISBN === book.ISBN &&
        hold.status === 'WAITING',
    )
  }

  // Place a book hold.
  async function placeHold(book) {
    if (submitting.current || !holdsReady) return

    if (holdBlocked) {
      setError(
        'Your outstanding fines are $5.00 or more. New holds are unavailable.',
      )
      return
    }

    const problem = reservationError(book, holds)

    if (problem) {
      setError(problem)
      return
    }

    submitting.current = true
    setPending(book.ISBN)
    setError('')
    setNotice('')

    const controller = new AbortController()
    mutation.current = controller

    const timeout = setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT,
    )

    try {
      const hold = demo
        ? {
            hold_id: `demo-${book.ISBN}-${Date.now()}`,
            ISBN: book.ISBN,
            title: book.title,
            author: book.author,
            created_at: daysFromToday(0),
            status: 'WAITING',
            queue_position: 1,
          }
        : await placeBookHold(book.ISBN, controller.signal)

      if (!validHolds([hold]) || hold.ISBN !== book.ISBN) {
        throw new Error(
          'The hold could not be confirmed. Reload the catalog before trying again.',
        )
      }

      setHolds((current) => [
        ...current.filter(
          (item) =>
            item.ISBN !== book.ISBN ||
            item.status !== 'WAITING',
        ),
        hold,
      ])

      setNotice(
        `Hold placed for ${book.title}. Your queue position is ${hold.queue_position}.`,
      )
    } catch (err) {
      setError(
        err.name === 'AbortError'
          ? 'The hold request timed out. Reload the catalog to check whether it was saved before retrying.'
          : err.message || 'Unable to place this hold.',
      )
    } finally {
      clearTimeout(timeout)
      mutation.current = null
      setPending(null)
      submitting.current = false
    }
  }

  // Cancel an existing hold.
  async function cancel(hold) {
    if (submitting.current) return

    submitting.current = true
    setPending(`cancel-${hold.hold_id}`)
    setError('')
    setNotice('')

    const controller = new AbortController()
    mutation.current = controller

    const timeout = setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT,
    )

    try {
      if (!demo) {
        await cancelBookHold(
          hold.hold_id,
          controller.signal,
        )
      }

      setHolds((current) =>
        current.map((item) =>
          item.hold_id === hold.hold_id
            ? { ...item, status: 'CANCELLED' }
            : item,
        ),
      )

      setNotice('Your hold has been cancelled.')

      if (!demo) {
        setAttempt((value) => value + 1)
      }
    } catch (err) {
      setError(
        err.name === 'AbortError'
          ? 'Cancellation timed out. Reload the catalog to check your holds before retrying.'
          : err.message || 'Unable to cancel this hold.',
      )
    } finally {
      clearTimeout(timeout)
      mutation.current = null
      setPending(null)
      submitting.current = false
    }
  }

  // Reload catalog and holds.
  function reload() {
    setAttempt((value) => value + 1)
  }

  return {
    books,
    holds,
    holdsReady,
    holdsLoading,
    holdsError,
    loading,
    pending,
    error,
    notice,
    isHeld,
    placeHold,
    cancel,
    reload,
  }
}