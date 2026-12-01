import { useState } from 'react'
import { signOut } from '../../api/auth.js'
import { daysUntil } from '../../utils/dates.js'
import Brand from '../../components/Brand.jsx'
import DashboardHeader from '../../components/DashboardHeader.jsx'
import LogoutButton from '../../components/LogoutButton.jsx'
import SearchBooks from '../catalog/SearchBooks.jsx'
import ReaderOverview from './ReaderOverview.jsx'
import ReaderLoans from './ReaderLoans.jsx'
import ReaderProfile from './ReaderProfile.jsx'

export default function ReaderDashboard({ account, demo, onLogout }) {
  const [page, setPage] = useState('Overview')
  const [query, setQuery] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [error, setError] = useState('')
  const { reader, loans } = account
  const active = loans.filter((loan) => !loan.return_date)
  const overdue = active.filter((loan) => daysUntil(loan.due_date) < 0)
  const returned = loans.filter((loan) => loan.return_date)
  const sortedActive = [...active].sort((a, b) => a.due_date.localeCompare(b.due_date))
  const matches = (showHistory ? loans : sortedActive).filter((loan) =>
    `${loan.title} ${loan.author} ${loan.ISBN}`.toLowerCase().includes(query.toLowerCase()),
  )
  async function logout() {
    setLogoutBusy(true)
    setError('')
    try {
      if (!demo) await signOut()
      onLogout()
    } catch {
      setError('Unable to sign out. Please try again.')
      setLogoutBusy(false)
    }
  }
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <p className="nav-label">MY LIBRARY</p>
        <nav aria-label="Main navigation">
          {['Overview', 'Search books', 'Loans', 'My profile'].map((item, index) => (
            <button
              key={item}
              className={page === item ? 'nav-item selected' : 'nav-item'}
              onClick={() => setPage(item)}
              aria-current={page === item ? 'page' : undefined}
            >
              <span className="nav-symbol" aria-hidden="true">
                {['▦', '⌕', '◷', '♙'][index]}
              </span>
              {item}
              {page === item && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="eyebrow">A FRIENDLY REMINDER</span>
          <h3>Enjoy every chapter.</h3>
          <p>
            Books are borrowed for 14 days. Return your copies to the library to keep the stories
            moving.
          </p>
        </div>
        <div className="sidebar-account">
          <span className="avatar">{reader.name[0]}</span>
          <div>
            <strong>{reader.name}</strong>
            <small>Reader #{reader.reader_id}</small>
          </div>
          <LogoutButton onLogout={logout} busy={logoutBusy} />
        </div>
      </aside>
      <div className="workspace">
        <DashboardHeader title="My library" page={page} onLogout={logout} logoutBusy={logoutBusy} />
        <main className="dashboard-main" id="main-content">
          {demo && (
            <div className="demo-banner">
              <span>
                <strong>Demo account</strong> · You’re viewing fictional library records.
              </span>
              <button onClick={logout}>
                Exit demo <span aria-hidden="true">↗</span>
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="error-message">
              {error}
            </p>
          )}
          <div className="page-heading">
            <div>
              <span className="eyebrow">YOUR READING SPACE</span>
              <h1>
                {page === 'Overview'
                  ? `Hello, ${reader.name.split(' ')[0]}.`
                  : page === 'Search books'
                    ? 'Your next great read.'
                    : page === 'Loans'
                      ? 'Your loans.'
                      : 'Your library profile.'}
              </h1>
              <p className="muted">
                {page === 'Overview'
                  ? 'A new day, another chapter. Here’s your library at a glance.'
                  : page === 'Search books'
                    ? 'Search the collection, check availability, and place holds on unavailable books.'
                    : page === 'Loans'
                      ? showHistory
                        ? 'Current and past checkouts, all in one place.'
                        : 'Your current checkouts and due dates. Show history to include returned books.'
                      : 'The details associated with your reader account.'}
              </p>
            </div>
            <span className="reader-tag">READER PORTAL</span>
          </div>
          {page === 'Overview' && (
            <ReaderOverview
              active={active}
              overdue={overdue}
              returned={returned}
              sortedActive={sortedActive}
              onViewLoans={() => {
                setPage('Loans')
                setShowHistory(false)
              }}
            />
          )}
          {page === 'Loans' && (
            <ReaderLoans
              query={query}
              setQuery={setQuery}
              showHistory={showHistory}
              setShowHistory={setShowHistory}
              matches={matches}
            />
          )}
          {page === 'My profile' && <ReaderProfile reader={reader} />}
          <SearchBooks demo={demo} visible={page === 'Search books'} />
          <footer className="dashboard-footer">
            <span>CHAPTER / LIBRARY MANAGEMENT SYSTEM</span>
            <span>A place for every reader.</span>
          </footer>
        </main>
      </div>
    </div>
  )
}
