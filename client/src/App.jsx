import { useEffect, useState } from 'react'

import {
  getAccount,
  getLibrarianDashboard
} from './api'

import Brand from './components/Brand'
import Login from './pages/Login'
import ReaderDashboard from './pages/ReaderDashboard'
import LibrarianDashboard from './pages/LibrarianDashboard'

import './App.css'

export default function App() {
  const [session, setSession] = useState(null)
  const [checking, setChecking] = useState(true)
  const [sessionError, setSessionError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    let active = true

    getLibrarianDashboard(controller.signal, false)
      .then(account => ({ type: 'librarian', account }))
      .catch(error => {
        if (error.status !== 401) throw error

        return getAccount(controller.signal, false)
          .then(account => ({ type: 'reader', account }))
      })
      .then(payload => {
        if (active) {
          setSession({ ...payload, demo: false })
        }
      })
      .catch(error => {
        if (active && error.status !== 401) {
          setSessionError(
            'Could not reconnect to the library service. Check that the Python server is running, then sign in again.'
          )
        }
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

    return () => {
      window.removeEventListener('library:session-expired', expired)
    }
  }, [])

  if (checking) {
    return (
      <main className="session-loading" role="status">
        <Brand />
        <p>Opening your library…</p>
      </main>
    )
  }

  if (!session) {
    return (
      <Login
        key={sessionError}
        initialError={sessionError}
        onLogin={(payload, demo) => {
          setSessionError('')
          setSession({ ...payload, demo })
        }}
      />
    )
  }

  if (session.type === 'librarian') {
    return (
      <LibrarianDashboard
        account={session.account}
        demo={session.demo}
        onLogout={() => {
          setSession(null)
          setSessionError('')
        }}
      />
    )
  }

  return (
    <ReaderDashboard
      account={session.account}
      demo={session.demo}
      onLogout={() => {
        setSession(null)
        setSessionError('')
      }}
    />
  )
}