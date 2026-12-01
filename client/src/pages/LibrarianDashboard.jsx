import { useEffect, useState } from 'react'
import { getLibrarianDashboard, signOut, searchLibrarianLoans, searchLibrarianMembers } from '../api'
import { daysUntil, formatDate } from '../utils/data'
import Brand from '../components/Brand'
import DashboardHeader from '../components/DashboardHeader'
import Status from '../components/Status'
import LogoutButton from '../components/LogoutButton'
import LibrarianCatalog from '../components/librarian/LibrarianCatalog'
import StaffManagement from '../components/librarian/StaffManagement'

function exportToPDF() {
  window.print()
}

export default function LibrarianDashboard({ account, demo, onLogout }) {
  const [library, setLibrary] = useState(account)
  const [page, setPage] = useState('Overview')
  const [query, setQuery] = useState('')
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [error, setError] = useState('')
  const [searchResults, setSearchResults] = useState({
    catalog: account.catalog || [],
    loans: account.loans || [],
    readers: account.readers || []
  })

  const { librarian, stats = {}, catalog = [], loans = [], readers = [] } = library

  const activeLoans = loans.filter(loan => !loan.return_date)
  const overdueLoans = activeLoans.filter(loan => daysUntil(loan.due_date) < 0)

  // Search using SQL through the backend
  useEffect(() => {
    if (page === 'Overview' || page === 'Catalog' || demo) return

    const controller = new AbortController()

    const timer = setTimeout(async () => {
      try {
        let results

        if (page === 'Active Loans') {
          results = await searchLibrarianLoans(query, controller.signal)
          if (!controller.signal.aborted) setSearchResults(previous => ({ ...previous, loans: results }))
        } else if (page === 'Members') {
          results = await searchLibrarianMembers(query, controller.signal)
          if (!controller.signal.aborted) setSearchResults(previous => ({ ...previous, readers: results }))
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
  const filteredLoans = demo ? loans.filter(loan => `${loan.title} ${loan.author} ${loan.readerName} ${loan.ISBN}`.toLowerCase().includes(value)) : searchResults.loans
  const filteredReaders = demo ? readers.filter(reader => `${reader.name} ${reader.email} ${reader.reader_id}`.toLowerCase().includes(value)) : searchResults.readers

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
    } catch {
      setError('Your changes were saved, but dashboard totals could not be refreshed. Reload the page to update them.')
    }
  }

  function changePage(item) {
    setPage(item)
    setQuery('')
    setError('')
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <p className="nav-label">LIBRARIAN DESK</p>
        <nav aria-label="Librarian navigation">
          {['Overview', 'Catalog', 'Active Loans', 'Members', 'Staff'].map((item, index) => (
            <button
              key={item}
              className={page === item ? 'nav-item selected' : 'nav-item'}
              onClick={() => changePage(item)}
              aria-current={page === item ? 'page' : undefined}
            >
              <span className="nav-symbol" aria-hidden="true">
                {['▦', '📚', '◷', '👤', '♙'][index]}
              </span>
              {item}
              {page === item && <span className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-note">
          <span className="eyebrow">SYSTEM DESK</span>
          <h3>Managing knowledge.</h3>
          <p>Oversee branch inventory, track active circulations, and support registered readers.</p>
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
        <DashboardHeader title="Librarian portal" page={page} onLogout={logout} logoutBusy={logoutBusy} />

        <main className="dashboard-main" id="main-content">
          {demo && (
            <div className="demo-banner">
              <span>
                <strong>Librarian demo mode</strong> · Managing fictional library records for {librarian.branch}.
              </span>
              <button onClick={logout}>Exit demo <span aria-hidden="true">↗</span></button>
            </div>
          )}

          {error && <p role="alert" className="error-message">{error}</p>}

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
                      : page === 'Members'
                        ? 'Registered Members'
                        : 'Staff Management'}
              </h1>
              <p className="muted">
                {page === 'Overview'
                  ? 'Branch inventory and active reader checkouts at a glance.'
                  : page === 'Catalog'
                    ? 'Search and inspect branch book inventory and available copies.'
                    : page === 'Active Loans'
                      ? 'Monitor active checkouts, due dates, and overdue books.'
                      : page === 'Members'
                        ? 'View registered library members and their active borrowing status.'
                        : 'View existing staff members and create new librarian accounts.'}
              </p>
            </div>
            <span className="reader-tag">LIBRARIAN PORTAL</span>
            <button className="button secondary print-button" onClick={exportToPDF}>Export PDF ↓</button>   
          </div>

          {page === 'Overview' && <>
            <div className="stats-grid">
              {[
                ['Total catalog books', stats.totalBooks ?? 0, 'Cataloged titles', '01'],
                ['Active circulations', stats.activeLoans ?? 0, 'Books currently checked out', '02'],
                ['Overdue notices', stats.overdueLoans ?? 0, stats.overdueLoans > 0 ? 'Require follow-up' : 'All items returned on time', '03']
              ].map(([label, value, note, number]) => (
                <section className="stat-card" key={label}>
                  <div><span>{label}</span><span className="stat-number">{number}</span></div>
                  <strong>{String(value).padStart(2, '0')}</strong>
                  <small>{note}</small>
                </section>
              ))}
            </div>

            {overdueLoans.length > 0 && (
              <div className="return-notice">
                <span className="notice-icon" aria-hidden="true">!</span>
                <div>
                  <strong>Attention required for overdue items.</strong>
                  <p>{overdueLoans.length} {overdueLoans.length === 1 ? 'loan is' : 'loans are'} past due. Review circulation records for follow-up.</p>
                </div>
                <button className="text-button" onClick={() => changePage('Active Loans')}>
                  View active loans →
                </button>
              </div>
            )}

            <section className="section-heading">
              <div>
                <h2>Recent circulations <span>{loans.length}</span></h2>
                <p className="muted">Latest checkouts and returns processed across the branch.</p>
              </div>
              <button className="text-button" onClick={() => changePage('Active Loans')}>
                View all loans ↗
              </button>
            </section>

            <div className="history-panel">
              <div className="table-scroll">
                <table>
                  <caption className="sr-only">Recent circulations</caption>
                  <thead>
                    <tr>
                      <th scope="col">Book</th>
                      <th scope="col">Reader</th>
                      <th scope="col">Checked out</th>
                      <th scope="col">Due date</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loans.slice(0, 5).map(loan => (
                      <tr key={loan.reserve_id}>
                        <td><strong>{loan.title}</strong><small>{loan.author} · {loan.ISBN}</small></td>
                        <td>{loan.readerName} (#{loan.readerId})</td>
                        <td>{formatDate(loan.reserve_date)}</td>
                        <td>{formatDate(loan.due_date)}</td>
                        <td><Status loan={loan} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!loans.length && <p className="empty-state">No circulation records found.</p>}
            </div>
          </>}

          {page === 'Catalog' && <LibrarianCatalog demo={demo} initialBooks={catalog} query={query} onQueryChange={setQuery} onChanged={refreshLibrary} />}

          {page === 'Active Loans' && (
            <section className="history-panel">
              <div className="history-tools">
                <label className="search-label" style={{ width: '100%' }}>
                  Search loans
                  <input
                    type="search"
                    placeholder="Title, author, or reader name"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                  />
                </label>
              </div>

              <p className="result-count" aria-live="polite">
                {filteredLoans.length} {filteredLoans.length === 1 ? 'loan' : 'loans'} found
              </p>

              <div className="table-scroll">
                <table>
                  <caption className="sr-only">Active and past loans</caption>
                  <thead>
                    <tr>
                      <th scope="col">Book</th>
                      <th scope="col">Reader</th>
                      <th scope="col">Checked out</th>
                      <th scope="col">Due date</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLoans.map(loan => (
                      <tr key={loan.reserve_id}>
                        <td><strong>{loan.title}</strong><small>{loan.author} · {loan.ISBN}</small></td>
                        <td>{loan.readerName}</td>
                        <td>{formatDate(loan.reserve_date)}</td>
                        <td>{formatDate(loan.due_date)}</td>
                        <td><Status loan={loan} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!filteredLoans.length && <p className="empty-state">No loans match your search.</p>}
            </section>
          )}

          {page === 'Members' && (
            <section className="history-panel">
              <div className="history-tools">
                <label className="search-label" style={{ width: '100%' }}>
                  Search members
                  <input
                    type="search"
                    placeholder="Reader name or email"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                  />
                </label>
              </div>

              <p className="result-count" aria-live="polite">
                {filteredReaders.length} {filteredReaders.length === 1 ? 'member' : 'members'} found
              </p>

              <div className="table-scroll">
                <table>
                  <caption className="sr-only">Registered library members</caption>
                  <thead>
                    <tr>
                      <th scope="col">Member</th>
                      <th scope="col">Email</th>
                      <th scope="col">Reader ID</th>
                      <th scope="col">Active Loans</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReaders.map(reader => (
                      <tr key={reader.reader_id}>
                        <td><strong>{reader.name}</strong></td>
                        <td>{reader.email}</td>
                        <td>#{reader.reader_id}</td>
                        <td>{reader.activeLoans} active</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!filteredReaders.length && <p className="empty-state">No members match your search.</p>}
            </section>
          )}
          {page === 'Staff' && (
            <StaffManagement demo={demo} />
          )}

          <footer className="dashboard-footer">
            <span>CHAPTER / LIBRARY MANAGEMENT SYSTEM</span>
            <span>Librarian portal · {librarian.branch}</span>
          </footer>
        </main>
      </div>
    </div>
  )
}