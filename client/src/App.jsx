
import { useEffect, useState } from 'react'
import { apiConfigured, signIn, signInLibrarian, signOut, searchLibrarianCatalog, searchLibrarianLoans, searchLibrarianMembers } from './api'
import { createDemoAccount, createLibrarianDemoAccount, daysUntil, formatDate } from './data'
import './App.css'
import SearchBooks from './SearchBooks'

// BRAND
function Mark() {
  return <span className="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2V4ZM12 6v15" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  </span>
}

function Brand() {
  return <div className="brand"><Mark /><span>Chapter<span className="brand-sub">LIBRARY MANAGEMENT</span></span></div>
}

// LOGIN
function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()

    if (!apiConfigured) {
      setError('The library database is not connected. Please check your API configuration.')
      return
    }

    setBusy(true)
    setError('')

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)

    try {
      const loginValue = email.trim()
      let account
      let type

      if (/^\d+$/.test(loginValue)) {
        account = await signInLibrarian(loginValue, password, controller.signal)
        type = 'librarian'
      } else {
        account = await signIn(loginValue, password, controller.signal)
        type = 'reader'
      }

      onLogin({ type, account }, false)
    } catch (err) {
      if (err.name === 'AbortError') setError('The request timed out. Please try again.')
      else if (err instanceof TypeError) setError('Unable to reach the library service. Please try again.')
      else setError(err.message)
    } finally {
      clearTimeout(timeout)
      setBusy(false)
      setPassword('')
    }
  }

  return (
    <main className="login-layout">
      <section className="welcome-panel">
        <Brand />
        <div className="welcome-copy">
          <span className="eyebrow light">YOUR NEXT CHAPTER STARTS HERE</span>
          <h1>A little curiosity.<br />A whole world<br /><em>to discover.</em></h1>
          <p>Your books, your borrowing, and your next great read. All together in one place.</p>
        </div>
        <div className="book-scene" aria-hidden="true">
          <div className="spine spine-one">STORIES THAT STAY</div>
          <div className="spine spine-two">THE ART OF DISCOVERY</div>
          <div className="spine spine-three">ONE MORE CHAPTER</div>
          <div className="book-flat" />
        </div>
        <p className="welcome-footer">A place for every reader.</p>
      </section>

      <section className="login-panel">
        <div className="login-top">YOUR PERSONAL LIBRARY, CONNECTED</div>

        <div className="login-form-wrap">
          <span className="eyebrow">WELCOME TO CHAPTER</span>
          <h2>Good to see you.</h2>
          <p className="muted">Sign in to pick up where you left off.</p>

          <form onSubmit={submit}>
            <label htmlFor="email">Email address or librarian ID</label>
            <input id="email" name="email" type="text" placeholder="Email address or librarian ID" autoComplete="username" required maxLength={120} value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />

            <label htmlFor="password">Password</label>
            <div className="password-field">
              <input id="password" name="password" type={visible ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} />
              <button type="button" className="password-toggle" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>{visible ? 'Hide' : 'Show'}</button>
            </div>

            <p className="form-help">Need access or a password reset? Contact your librarian.</p>
            {error && <p role="alert" className="error-message">{error}</p>}
            <button className="button primary full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">↗</span></button>
          </form>

          <div className="divider"><span>Take a look around</span></div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <button className="button secondary" disabled={busy} onClick={() => onLogin({ type: 'reader', account: createDemoAccount() }, true)}>Reader demo <span aria-hidden="true">→</span></button>
            <button className="button secondary" disabled={busy} onClick={() => onLogin({ type: 'librarian', account: createLibrarianDemoAccount() }, true)}>Librarian demo <span aria-hidden="true">→</span></button>
          </div>

          <p className="demo-note">Demo mode uses fictional records. No library account needed.</p>
        </div>

        <p className="login-bottom">Library Database Management System <span>01 / ACCESS PORTAL</span></p>
      </section>
    </main>
  )
}

// SHARED COMPONENTS
function Status({ loan }) {
  const days = daysUntil(loan.due_date)
  const status = loan.return_date ? 'returned' : days < 0 ? 'overdue' : days <= 3 ? 'soon' : 'active'
  const label = loan.return_date ? 'Returned' : days < 0 ? `${-days} day${days === -1 ? '' : 's'} overdue` : days === 0 ? 'Due today' : `Due in ${days} day${days === 1 ? '' : 's'}`

  return <span className={`badge ${status}`}>{label}</span>
}

function BookCover({ loan, small = false }) {
  return <div aria-hidden="true" className={`book-cover ${loan.color || 'sage'} ${small ? 'small' : ''}`}>
    <span>CHAPTER COLLECTION</span>
    <strong>{loan.title}</strong>
    <i />
    <span>{loan.author}</span>
  </div>
}

// READER DASHBOARD
function Dashboard({ account, demo, onLogout }) {
  const [page, setPage] = useState('Overview')
  const [query, setQuery] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [error, setError] = useState('')

  const { reader, loans = [] } = account
  const active = loans.filter(loan => !loan.return_date)
  const overdue = active.filter(loan => daysUntil(loan.due_date) < 0)
  const returned = loans.filter(loan => loan.return_date)
  const sortedActive = [...active].sort((a, b) => a.due_date.localeCompare(b.due_date))
  const matches = (showHistory ? loans : sortedActive).filter(loan => `${loan.title} ${loan.author} ${loan.ISBN}`.toLowerCase().includes(query.toLowerCase()))

  async function logout() {
    setLogoutBusy(true)
    setError('')
    try {
      if (!demo) await signOut('reader')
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
            <button key={item} className={page === item ? 'nav-item selected' : 'nav-item'} onClick={() => setPage(item)} aria-current={page === item ? 'page' : undefined}>
              <span className="nav-symbol" aria-hidden="true">{['▦', '⌕', '◷', '♙'][index]}</span>
              {item}
              {page === item && <span className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-note">
          <span className="eyebrow">A FRIENDLY REMINDER</span>
          <h3>Enjoy every chapter.</h3>
          <p>Books are borrowed for 14 days. Return your copies to the library to keep the stories moving.</p>
        </div>

        <div className="sidebar-account">
          <span className="avatar">{reader.name[0]}</span>
          <div><strong>{reader.name}</strong><small>Reader #{reader.reader_id}</small></div>
          <button className="signout" onClick={logout} disabled={logoutBusy} aria-label="Sign out">{logoutBusy ? '…' : '↪'}</button>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <span>My library <span className="breadcrumb">/ {page}</span></span>
          <span className="today">{new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric' })}</span>
        </header>

        <main className="dashboard-main" id="main-content">
          {demo && <div className="demo-banner"><span><strong>Demo account</strong> · You're viewing fictional library records.</span><button onClick={logout}>Exit demo <span aria-hidden="true">↗</span></button></div>}
          {error && <p role="alert" className="error-message">{error}</p>}

          <div className="page-heading">
            <div>
              <span className="eyebrow">YOUR READING SPACE</span>
              <h1>{page === 'Overview' ? `Hello, ${reader.name.split(' ')[0]}.` : page === 'Search books' ? 'Your next great read.' : page === 'Loans' ? 'Your loans.' : 'Your library profile.'}</h1>
              <p className="muted">{page === 'Overview' ? 'A new day, another chapter. Here’s your library at a glance.' : page === 'Search books' ? 'Search the collection, check availability, and reserve your next read.' : page === 'Loans' ? 'Your current checkouts and due dates. Show history to include returned books.' : 'The details associated with your reader account.'}</p>
            </div>
            <span className="reader-tag">READER PORTAL</span>
          </div>

          {page === 'Overview' && <>
            <div className="stats-grid">
              {[
                ['Currently borrowed', active.length, 'Books in your hands', '01'],
                ['Overdue books', overdue.length, overdue.length ? 'A return is due' : 'You’re all caught up', '02'],
                ['Books returned', returned.length, 'Chapters completed', '03']
              ].map(([label, value, note, number]) => (
                <section className="stat-card" key={label}>
                  <div><span>{label}</span><span className="stat-number">{number}</span></div>
                  <strong>{String(value).padStart(2, '0')}</strong>
                  <small>{note}</small>
                </section>
              ))}
            </div>

            {overdue.length > 0 && <div className="return-notice">
              <span className="notice-icon" aria-hidden="true">!</span>
              <div><strong>A small reminder for your next library visit.</strong><p>{overdue.length} {overdue.length === 1 ? 'book is' : 'books are'} overdue. Please return {overdue.length === 1 ? 'it' : 'them'} to your librarian.</p></div>
              <button className="text-button" onClick={() => { setPage('Loans'); setShowHistory(false) }}>View loans →</button>
            </div>}

            <section>
              <div className="section-heading">
                <div><h2>On your bookshelf <span>{active.length}</span></h2><p className="muted">Your current checkouts, ordered by due date.</p></div>
                <button className="text-button" onClick={() => { setPage('Loans'); setShowHistory(false) }}>View loans ↗</button>
              </div>

              <div className="books-grid">
                {sortedActive.length ? sortedActive.map(loan => (
                  <article className="loan-card" key={loan.reserve_id}>
                    <div className="cover-stage"><BookCover loan={loan} /></div>
                    <div className="loan-details">
                      <span className="genre">{loan.genre || 'Library collection'}</span>
                      <h3>{loan.title}</h3>
                      <p className="muted">{loan.author}</p>
                      <div className="loan-date"><span>Due {formatDate(loan.due_date)}</span><Status loan={loan} /></div>
                    </div>
                  </article>
                )) : <div className="empty-state"><h3>Your bookshelf is ready for a new story.</h3><p>Visit your librarian to check out your next book.</p></div>}
              </div>
            </section>

            <section className="reading-footer">
              <Mark />
              <div><h3>Good stories are meant to be shared.</h3><p>Return your books within 14 days so another reader can discover them.</p></div>
              <span aria-hidden="true">✦</span>
            </section>
          </>}

          {page === 'Loans' && <section className="history-panel">
            <div className="history-tools">
              <label className="search-label">Search your loans<input type="search" placeholder="Title, author, or ISBN" value={query} onChange={e => setQuery(e.target.value)} /></label>
              <label className="history-toggle"><input type="checkbox" checked={showHistory} onChange={e => setShowHistory(e.target.checked)} /> Show history</label>
            </div>
            <p className="result-count" aria-live="polite">{matches.length} {showHistory ? '' : 'current '}{matches.length === 1 ? 'loan' : 'loans'} found</p>
            <div className="table-scroll">
              <table>
                <caption className="sr-only">{showHistory ? 'Current loans and borrowing history' : 'Your current loans'}</caption>
                <thead><tr><th scope="col">Book</th><th scope="col">Checked out</th><th scope="col">Due date</th>{showHistory && <th scope="col">Returned</th>}<th scope="col">Status</th></tr></thead>
                <tbody>{matches.map(loan => <tr key={loan.reserve_id}>
                  <td><strong>{loan.title}</strong><small>{loan.author} · {loan.ISBN}</small></td>
                  <td>{formatDate(loan.reserve_date)}</td>
                  <td>{formatDate(loan.due_date)}</td>
                  {showHistory && <td>{loan.return_date ? formatDate(loan.return_date) : '—'}</td>}
                  <td><Status loan={loan} /></td>
                </tr>)}</tbody>
              </table>
            </div>
            {!matches.length && <p className="empty-state">{query ? 'No loans match your search. Try another title, author, or ISBN.' : showHistory ? 'You have no loans yet.' : 'You have no current loans. Select Show history to see past checkouts.'}</p>}
          </section>}

          {page === 'My profile' && <section className="profile-panel">
            <div className="profile-intro">
              <span className="avatar large">{reader.name[0]}</span>
              <h2>{reader.name}</h2>
              <p className="muted">Library reader #{reader.reader_id}</p>
            </div>
            <dl>
              {[
                ['Full name', reader.name],
                ['Email address', reader.email],
                ['Phone number', reader.phone_no],
                ['Address', reader.address]
              ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not provided'}</dd></div>)}
            </dl>
            <p className="profile-help">Need to update your details? Ask your librarian to update your member record.</p>
          </section>}

          <SearchBooks demo={demo} visible={page === 'Search books'} />
          <footer className="dashboard-footer"><span>CHAPTER / LIBRARY MANAGEMENT SYSTEM</span><span>A place for every reader.</span></footer>
        </main>
      </div>
    </div>
  )
}

// LIBRARIAN DASHBOARD
function LibrarianDashboard({ account, demo, onLogout }) {
  const [page, setPage] = useState('Overview')
  const [query, setQuery] = useState('')
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [error, setError] = useState('')
  const [searchResults, setSearchResults] = useState({
    catalog: account.catalog || [],
    loans: account.loans || [],
    readers: account.readers || []
  })

  const { librarian, stats = {}, catalog = [], loans = [], readers = [] } = account

  const activeLoans = loans.filter(loan => !loan.return_date)
  const overdueLoans = activeLoans.filter(loan => daysUntil(loan.due_date) < 0)

  // Search using SQL through the backend
  useEffect(() => {
    if (page === 'Overview') return

    if (demo) {
      const value = query.toLowerCase()

      setSearchResults({
        catalog: catalog.filter(book =>
          `${book.title} ${book.author} ${book.ISBN} ${book.genre}`.toLowerCase().includes(value)
        ),
        loans: loans.filter(loan =>
          `${loan.title} ${loan.author} ${loan.readerName} ${loan.ISBN}`.toLowerCase().includes(value)
        ),
        readers: readers.filter(reader =>
          `${reader.name} ${reader.email} ${reader.reader_id}`.toLowerCase().includes(value)
        )
      })

      return
    }

    const controller = new AbortController()

    const timer = setTimeout(async () => {
      try {
        let results

        if (page === 'Catalog') {
          results = await searchLibrarianCatalog(query, controller.signal)
          setSearchResults(previous => ({ ...previous, catalog: results }))
        } else if (page === 'Active Loans') {
          results = await searchLibrarianLoans(query, controller.signal)
          setSearchResults(previous => ({ ...previous, loans: results }))
        } else if (page === 'Members') {
          results = await searchLibrarianMembers(query, controller.signal)
          setSearchResults(previous => ({ ...previous, readers: results }))
        }

        setError('')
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

  const filteredCatalog = searchResults.catalog
  const filteredLoans = searchResults.loans
  const filteredReaders = searchResults.readers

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
          {['Overview', 'Catalog', 'Active Loans', 'Members'].map((item, index) => (
            <button
              key={item}
              className={page === item ? 'nav-item selected' : 'nav-item'}
              onClick={() => changePage(item)}
              aria-current={page === item ? 'page' : undefined}
            >
              <span className="nav-symbol" aria-hidden="true">
                {['▦', '📚', '◷', '👤'][index]}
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
          <button
            className="signout"
            onClick={logout}
            disabled={logoutBusy}
            aria-label="Sign out"
          >
            {logoutBusy ? '…' : '↪'}
          </button>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <span>Librarian portal <span className="breadcrumb">/ {page}</span></span>
          <span className="today">
            {new Date().toLocaleDateString(undefined, {
              weekday: 'short',
              month: 'long',
              day: 'numeric'
            })}
          </span>
        </header>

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
                      : 'Registered Members'}
              </h1>
              <p className="muted">
                {page === 'Overview'
                  ? 'Branch inventory and active reader checkouts at a glance.'
                  : page === 'Catalog'
                    ? 'Search and inspect branch book inventory and available copies.'
                    : page === 'Active Loans'
                      ? 'Monitor active checkouts, due dates, and overdue books.'
                      : 'View registered library members and their active borrowing status.'}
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

          {page === 'Catalog' && (
            <section className="history-panel">
              <div className="history-tools">
                <label className="search-label" style={{ width: '100%' }}>
                  Search catalog
                  <input
                    type="search"
                    placeholder="Title, author, ISBN, or genre"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                  />
                </label>
              </div>

              <p className="result-count" aria-live="polite">
                {filteredCatalog.length} {filteredCatalog.length === 1 ? 'title' : 'titles'} found
              </p>

              <div className="table-scroll">
                <table>
                  <caption className="sr-only">Library catalog inventory</caption>
                  <thead>
                    <tr>
                      <th scope="col">Title & Author</th>
                      <th scope="col">ISBN</th>
                      <th scope="col">Genre</th>
                      <th scope="col">Copies Available</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCatalog.map(book => (
                      <tr key={book.ISBN}>
                        <td><strong>{book.title}</strong><small>{book.author}</small></td>
                        <td>{book.ISBN}</td>
                        <td>{book.genre}</td>
                        <td>{book.copiesAvailable} / {book.copiesTotal} available</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!filteredCatalog.length && <p className="empty-state">No books match your search.</p>}
            </section>
          )}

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

          <footer className="dashboard-footer">
            <span>CHAPTER / LIBRARY MANAGEMENT SYSTEM</span>
            <span>Librarian portal · {librarian.branch}</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

function exportToPDF() {
  window.print()
}

// MAIN APP
export default function App() {
  const [session, setSession] = useState(null)

  function handleLogin(payload, demo) {
    setSession({ ...payload, demo })
  }

  function handleLogout() {
    setSession(null)
  }

  if (!session) return <Login onLogin={handleLogin} />

  if (session.type === 'librarian') {
    return <LibrarianDashboard account={session.account} demo={session.demo} onLogout={handleLogout} />
  }

  return <Dashboard account={session.account} demo={session.demo} onLogout={handleLogout} />
}