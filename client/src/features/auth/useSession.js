import { useEffect, useState } from 'react'
import { getAccount } from '../../api/auth.js'
import { getLibrarianDashboard } from '../../api/librarian.js'

export default function useSession() {
  const [session, setSession] = useState(null)
  const [checking, setChecking] = useState(true)
  const [sessionError, setSessionError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    let active = true
    getLibrarianDashboard(controller.signal, false)
      .then((account) => ({ type: 'librarian', account }))
      .catch((error) => {
        if (error.status !== 401) throw error
        return getAccount(controller.signal, false).then((account) => ({ type: 'reader', account }))
      })
      .then((payload) => {
        if (active) setSession({ ...payload, demo: false })
      })
      .catch((error) => {
        if (active && error.status !== 401)
          setSessionError(
            'Could not reconnect to the library service. Check that the Python server is running, then sign in again.',
          )
      })
      .finally(() => {
        clearTimeout(timeout)
        if (active) setChecking(false)
      })
    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [])

  useEffect(() => {
    function expired() {
      setSession(null)
      setSessionError('Your session has expired. Please sign in again.')
    }
    window.addEventListener('library:session-expired', expired)
    return () => window.removeEventListener('library:session-expired', expired)
  }, [])

  function handleLogin(payload, demo) {
    setSessionError('')
    setSession({ ...payload, demo })
  }

  function handleLogout() {
    setSession(null)
    setSessionError('')
  }

  return { session, checking, sessionError, handleLogin, handleLogout }
}
