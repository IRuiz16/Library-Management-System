import { useEffect, useState } from 'react'
import { signOut } from '../../api/auth.js'
import {
  getLibrarianDashboard,
  searchLibrarianLoans,
  searchLibrarianMembers,
  searchLibrarianHolds,
} from '../../api/librarian.js'
import { daysUntil } from '../../utils/dates.js'
import Brand from '../../components/Brand.jsx'
import DashboardHeader from '../../components/DashboardHeader.jsx'
import LogoutButton from '../../components/LogoutButton.jsx'
import { exportToPDF } from '../../utils/exportToPDF.js'
import LibrarianCatalog from './catalog/LibrarianCatalog.jsx'
import LibrarianOverview from './LibrarianOverview.jsx'
import LibrarianLoans from './LibrarianLoans.jsx'
import LibrarianMembers from './LibrarianMembers.jsx'
import LibrarianHolds from './LibrarianHolds.jsx'
import LibrarianManagement from './LibrarianManagement.jsx'

export default function LibrarianDashboard({ account, demo, onLogout }) {
  const [library, setLibrary] = useState(account)
  const [page, setPage] = useState('Overview')
  const [query, setQuery] = useState('')
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [error, setError] = useState('')
  const [searchResults, setSearchResults] = useState({
    catalog: account.catalog || [],
    loans: account.loans || [],
    readers: account.readers || [],
    holds: account.holds || [],
  })

  const { librarian, stats = {}, catalog = [], loans = [], readers = [] } = library

  const activeLoans = loans.filter((loan) => !loan.return_date)
  const overdueLoans = activeLoans.filter((loan) => daysUntil(loan.due_date) < 0)

  // Search using SQL through the backend
  useEffect(() => {
    if (page === 'Overview' || page === 'Catalog' || page === 'Staff Management' || demo) return

    const controller = new AbortController()

    const timer = setTimeout(async () => {
      try {
        let results

        if (page === 'Active Loans') {
          results = await searchLibrarianLoans(query, controller.signal)
          if (!controller.signal.aborted)
            setSearchResults((previous) => ({ ...previous, loans: results }))
        } else if (page === 'Active Holds') {
          results = await searchLibrarianHolds(query, controller.signal)
          if (!controller.signal.aborted)
            setSearchResults((previous) => ({ ...previous, holds: results }))
        } else if (page === 'Members') {
          results = await searchLibrarianMembers(query, controller.signal)
          if (!controller.signal.aborted)
            setSearchResults((previous) => ({ ...previous, readers: results }))
        }

        if (!controller.signal.aborted) setError('')
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to search library records.')
        }
      }
    }, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [page, query, demo, catalog, loans, readers])

  const value = query.toLowerCase()
  const filteredLoans = demo
    ? loans.filter((loan) =>
        `${loan.title} ${loan.author} ${loan.readerName} ${loan.ISBN}`
          .toLowerCase()
          .includes(value),
      )
    : searchResults.loans
  const filteredReaders = demo
    ? readers.filter((reader) =>
        `${reader.name} ${reader.email} ${reader.reader_id}`.toLowerCase().includes(value),
      )
    : searchResults.readers
  const filteredHolds = demo
    ? (library.holds || []).filter((hold) =>
        `${hold.title} ${hold.readerName} ${hold.reader_id} ${hold.ISBN}`
          .toLowerCase()
          .includes(value),
      )
    : searchResults.holds
  async function logout() {
    setLogoutBusy(true)
    setError('')

    try {
      if (!demo) await signOut('librarian')
      onLogout()
    } catch {
      setError('Unable to sign out. Please try again.')
      setLogoutBusy(false)
    }
  }

  async function refreshLibrary() {
    if (demo) return
    try {
      const updated = await getLibrarianDashboard(AbortSignal.timeout(15000))
      setLibrary(updated)
      setSearchResults((previous) => ({
        ...previous,
        loans: updated.loans || [],
        readers: updated.readers || [],
      }))
    } catch {
      setError(
        'Your changes were saved, but dashboard totals could not be refreshed. Reload the page to update them.',
      )
    }
  }

  function changePage(item) {
    setPage(item)
    setQuery('')
    setError('')
  }

  return (
    <div className="app-shell librarian-dashboard">
      <aside className="sidebar">
        <Brand />
        <p className="nav-label">LIBRARIAN DESK</p>
        <nav aria-label="Librarian navigation">
          {[
            'Overview',
            'Catalog',
            'Active Loans',
            'Active Holds',
            'Members',
            'Staff Management',
          ].map((item, index) => (
            <button
              key={item}
              className={page === item ? 'nav-item selected' : 'nav-item'}
              onClick={() => changePage(item)}
              aria-current={page === item ? 'page' : undefined}
            >
              <span className="nav-symbol" aria-hidden="true">
                {['▦', '📚', '◷', '▤', '👤', '⚙'][index]}
              </span>
              {item}
              {page === item && <span className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-note">
          <span className="eyebrow">SYSTEM DESK</span>
          <h3>Managing knowledge.</h3>
          <p>
            Oversee branch inventory, track active circulations, and support registered readers.
          </p>
        </div>

        <div className="sidebar-account">
          <span className="avatar">{librarian.name[0]}</span>
          <div>
            <strong>{librarian.name}</strong>
            <small>{librarian.role}</small>
          </div>
          <LogoutButton onLogout={logout} busy={logoutBusy} />
        </div>
      </aside>

      <div className="workspace">
        <DashboardHeader
          title="Librarian portal"
          page={page}
          onLogout={logout}
          logoutBusy={logoutBusy}
        />

        <main className="dashboard-main" id="main-content">
          {demo && (
            <div className="demo-banner">
              <span>
                <strong>Librarian demo mode</strong> · Managing fictional library records for{' '}
                {librarian.branch}.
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
              <span className="eyebrow">ADMINISTRATION & CIRCULATION</span>
              <h1>
                {page === 'Overview'
                  ? `Welcome back, ${librarian.name.split(' ')[0]}.`
                  : page === 'Catalog'
                    ? 'Library Catalog'
                    : page === 'Active Loans'
                      ? 'Circulation & Loans'
                      : page === 'Active Holds'
                        ? 'Active Holds'
                        : page === 'Staff Management'
                          ? 'Staff Management'
                          : 'Registered Members'}
              </h1>
              <p className="muted">
                {page === 'Overview'
                  ? 'Branch inventory and active reader checkouts at a glance.'
                  : page === 'Catalog'
                    ? 'Search and inspect branch book inventory and available copies.'
                    : page === 'Active Loans'
                      ? 'Monitor active checkouts, due dates, and overdue books.'
                      : page === 'Active Holds'
                        ? 'Manage and monitor active holds.'
                        : page === 'Staff Management'
                          ? 'Create librarian accounts and view current staff.'
                          : 'View registered library members and their active borrowing status.'}
              </p>
            </div>
            <span className="reader-tag">LIBRARIAN PORTAL</span>
            <button type="button" className="button secondary print-button" onClick={exportToPDF}>
              Export PDF ↓
            </button>
          </div>

          {page === 'Overview' && (
            <LibrarianOverview
              stats={stats}
              overdueLoans={overdueLoans}
              loans={loans}
              changePage={changePage}
            />
          )}

          {page === 'Catalog' && (
            <LibrarianCatalog
              demo={demo}
              initialBooks={catalog}
              query={query}
              onQueryChange={setQuery}
              onChanged={refreshLibrary}
            />
          )}

          {page === 'Active Loans' && (
            <LibrarianLoans
              query={query}
              setQuery={setQuery}
              filteredLoans={filteredLoans}
              readers={readers}
              catalog={catalog}
              demo={demo}
              onChanged={refreshLibrary}
            />
          )}

          {page === 'Active Holds' && (
            <LibrarianHolds query={query} setQuery={setQuery} filteredHolds={filteredHolds} />
          )}

          {page === 'Members' && (
            <LibrarianMembers query={query} setQuery={setQuery} filteredReaders={filteredReaders} />
          )}

          {page === 'Staff Management' && <LibrarianManagement demo={demo} />}

          <footer className="dashboard-footer">
            <span>CHAPTER / LIBRARY MANAGEMENT SYSTEM</span>
            <span>Librarian portal · {librarian.branch}</span>
          </footer>
        </main>
      </div>
    </div>
  )
}
