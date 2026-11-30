import { useEffect, useState } from 'react'
import { getAccount, registerAccount, signIn, signOut } from './api'
import { createDemoAccount, daysUntil, formatDate } from './data'
import './App.css'
import SearchBooks from './SearchBooks'

function Mark() {
  return <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2V4ZM12 6v15" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg></span>
}
function Brand() { return <div className="brand"><Mark /><span>Chapter<span className="brand-sub">LIBRARY MANAGEMENT</span></span></div> }

function Login({ onLogin, initialError = '' }) {
  const [registering, setRegistering] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    if (registering && password !== confirmation) {
      setError('Your passwords do not match. Please try again.')
      return
    }
    setBusy(true)
    setError('')
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)
    try {
      const account = registering
        ? await registerAccount({ name: name.trim(), email: email.trim(), password, phone_no: phone.trim() || null, address: address.trim() || null }, controller.signal)
        : await signIn(email.trim(), password, controller.signal)
      onLogin(account, false)
    }
    catch (err) { setError(err.name === 'AbortError' ? 'The request timed out. Please try again.' : err instanceof TypeError ? 'Unable to reach the library service. Please try again.' : err.message) }
    finally { clearTimeout(timeout); setBusy(false); setPassword(''); setConfirmation('') }
  }
  return <main className="login-layout">
    <section className="welcome-panel">
      <Brand />
      <div className="welcome-copy"><span className="eyebrow light">YOUR NEXT CHAPTER STARTS HERE</span><h1>A little curiosity.<br />A whole world <br /><em>to discover.</em></h1><p>Your books, your borrowing, and your next great read. All together in one place.</p></div>
      <div className="book-scene" aria-hidden="true"><div className="spine spine-one">STORIES THAT STAY</div><div className="spine spine-two">THE ART OF DISCOVERY</div><div className="spine spine-three">ONE MORE CHAPTER</div><div className="book-flat" /></div>
      <p className="welcome-footer">A place for every reader.</p>
    </section>
    <section className="login-panel"><div className="login-top">YOUR PERSONAL LIBRARY, CONNECTED</div><div className="login-form-wrap"><span className="eyebrow">WELCOME TO CHAPTER</span><h2>{registering ? 'Start your next chapter.' : 'Good to see you.'}</h2><p className="muted">{registering ? 'Create your reader account to join the library.' : 'Sign in to pick up where you left off.'}</p>
      <form onSubmit={submit}>
        {registering && <><label htmlFor="full-name">Full name</label><input id="full-name" name="name" autoComplete="name" required maxLength={80} value={name} onChange={e => setName(e.target.value)} disabled={busy} /></>}
        <label htmlFor="email">Email address</label><input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="username" required maxLength={120} value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />
        <label htmlFor="password">Password</label><div className="password-field"><input id="password" name="password" type={visible ? 'text' : 'password'} placeholder={registering ? 'At least 8 characters' : 'Enter your password'} autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : 1} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /><button type="button" className="password-toggle" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>{visible ? 'Hide' : 'Show'}</button></div>
        {registering && <>
          <label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type={visible ? 'text' : 'password'} autoComplete="new-password" required maxLength={128} value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={busy} />
          <label htmlFor="phone">Phone number <span className="optional-label">(optional)</span></label><input id="phone" name="phone_no" type="tel" autoComplete="tel" maxLength={25} value={phone} onChange={e => setPhone(e.target.value)} disabled={busy} />
          <label htmlFor="address">Address <span className="optional-label">(optional)</span></label><input id="address" name="address" autoComplete="street-address" maxLength={160} value={address} onChange={e => setAddress(e.target.value)} disabled={busy} />
        </>}
        <p className="form-help">{registering ? 'Your account will be saved to the library database.' : 'Forgot your password? Contact your librarian.'}</p>
        {error && <p role="alert" className="error-message">{error}</p>}
        <button className="button primary full" disabled={busy}>{busy ? registering ? 'Creating account…' : 'Signing in…' : registering ? 'Create account' : 'Sign in'}<span aria-hidden="true">↗</span></button>
      </form>
      <p className="auth-switch">{registering ? 'Already have an account?' : 'New to the library?'}{' '}<button className="text-button" disabled={busy} onClick={() => { setRegistering(!registering); setError(''); setPassword(''); setConfirmation(''); setVisible(false) }}>{registering ? 'Back to sign in' : 'Create an account'}</button></p>
      <div className="divider"><span>Take a look around</span></div>
      <button className="button secondary full" disabled={busy} onClick={() => onLogin(createDemoAccount(), true)}>Explore demo account <span aria-hidden="true">→</span></button>
      <p className="demo-note">Demo mode uses fictional records. No library account needed.</p>
    </div><p className="login-bottom">Library Database Management System <span>01 / READER ACCESS</span></p></section>
  </main>
}

function Status({ loan }) {
  const days = daysUntil(loan.due_date)
  return <span className={`badge ${loan.return_date ? 'returned' : days < 0 ? 'overdue' : days <= 3 ? 'soon' : 'active'}`}>{loan.return_date ? 'Returned' : days < 0 ? `${-days} day${days === -1 ? '' : 's'} overdue` : days === 0 ? 'Due today' : `Due in ${days} day${days === 1 ? '' : 's'}`}</span>
}
function BookCover({ loan, small = false }) {
  return <div aria-hidden="true" className={`book-cover ${loan.color || 'sage'} ${small ? 'small' : ''}`}><span>CHAPTER COLLECTION</span><strong>{loan.title}</strong><i /><span>{loan.author}</span></div>
}

function Dashboard({ account, demo, onLogout }) {
  const [page, setPage] = useState('Overview')
  const [query, setQuery] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [error, setError] = useState('')
  const { reader, loans } = account
  const active = loans.filter(loan => !loan.return_date)
  const overdue = active.filter(loan => daysUntil(loan.due_date) < 0)
  const returned = loans.filter(loan => loan.return_date)
  const sortedActive = [...active].sort((a, b) => a.due_date.localeCompare(b.due_date))
  const matches = (showHistory ? loans : sortedActive).filter(loan => `${loan.title} ${loan.author} ${loan.ISBN}`.toLowerCase().includes(query.toLowerCase()))
  async function logout() {
    setLogoutBusy(true)
    setError('')
    try { if (!demo) await signOut(); onLogout() }
    catch { setError('Unable to sign out. Please try again.'); setLogoutBusy(false) }
  }
  return <div className="app-shell"><aside className="sidebar"><Brand /><p className="nav-label">MY LIBRARY</p><nav aria-label="Main navigation">{['Overview', 'Search books', 'Loans', 'My profile'].map((item, index) => <button key={item} className={page === item ? 'nav-item selected' : 'nav-item'} onClick={() => setPage(item)} aria-current={page === item ? 'page' : undefined}><span className="nav-symbol" aria-hidden="true">{['▦', '⌕', '◷', '♙'][index]}</span>{item}{page === item && <span className="nav-dot" />}</button>)}</nav><div className="sidebar-note"><span className="eyebrow">A FRIENDLY REMINDER</span><h3>Enjoy every chapter.</h3><p>Books are borrowed for 14 days. Return your copies to the library to keep the stories moving.</p></div><div className="sidebar-account"><span className="avatar">{reader.name[0]}</span><div><strong>{reader.name}</strong><small>Reader #{reader.reader_id}</small></div><button className="signout" onClick={logout} disabled={logoutBusy} aria-label="Log out">{logoutBusy ? 'Logging out…' : 'Log out'}</button></div></aside>
    <div className="workspace"><header className="topbar">
      <span>My library <span className="breadcrumb">/ {page}</span></span>
      <div className="topbar-actions">
        <span className="today">{new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric' })}</span>
        <button type="button" className="logout-button" onClick={logout} disabled={logoutBusy}>
          {logoutBusy ? 'Logging out…' : 'Log out'}
        </button>
      </div>
    </header>
      <main className="dashboard-main" id="main-content">{demo && <div className="demo-banner"><span><strong>Demo account</strong> · You’re viewing fictional library records.</span><button onClick={logout}>Exit demo <span aria-hidden="true">↗</span></button></div>}{error && <p role="alert" className="error-message">{error}</p>}
      <div className="page-heading"><div><span className="eyebrow">YOUR READING SPACE</span><h1>{page === 'Overview' ? `Hello, ${reader.name.split(' ')[0]}.` : page === 'Search books' ? 'Your next great read.' : page === 'Loans' ? 'Your loans.' : 'Your library profile.'}</h1><p className="muted">{page === 'Overview' ? 'A new day, another chapter. Here’s your library at a glance.' : page === 'Search books' ? 'Search the collection, check availability, and reserve your next read.' : page === 'Loans' ? showHistory ? 'Current and past checkouts, all in one place.' : 'Your current checkouts and due dates. Show history to include returned books.' : 'The details associated with your reader account.'}</p></div><span className="reader-tag">READER PORTAL</span></div>
      {page === 'Overview' && <>
        <div className="stats-grid">{[['Currently borrowed', active.length, 'Books in your hands', '01'], ['Overdue books', overdue.length, overdue.length ? 'A return is due' : 'You’re all caught up', '02'], ['Books returned', returned.length, 'Chapters completed', '03']].map(([label, value, note, number]) => <section className="stat-card" key={label}><div><span>{label}</span><span className="stat-number">{number}</span></div><strong>{String(value).padStart(2, '0')}</strong><small>{note}</small></section>)}</div>
        {overdue.length > 0 && <div className="return-notice"><span className="notice-icon" aria-hidden="true">!</span><div><strong>A small reminder for your next library visit.</strong><p>{overdue.length} {overdue.length === 1 ? 'book is' : 'books are'} overdue. Please return {overdue.length === 1 ? 'it' : 'them'} to your librarian.</p></div><button className="text-button" onClick={() => { setPage('Loans'); setShowHistory(false) }}>View loans →</button></div>}
        <section><div className="section-heading"><div><h2>On your bookshelf <span>{active.length}</span></h2><p className="muted">Your current checkouts, ordered by due date.</p></div><button className="text-button" onClick={() => { setPage('Loans'); setShowHistory(false) }}>View loans ↗</button></div><div className="books-grid">{sortedActive.length ? sortedActive.map(loan => <article className="loan-card" key={loan.reserve_id}><div className="cover-stage"><BookCover loan={loan} /></div><div className="loan-details"><span className="genre">{loan.genre || 'Library collection'}</span><h3>{loan.title}</h3><p className="muted">{loan.author}</p><div className="loan-date"><span>Due {formatDate(loan.due_date)}</span><Status loan={loan} /></div></div></article>) : <div className="empty-state"><h3>Your bookshelf is ready for a new story.</h3><p>Visit your librarian to check out your next book.</p></div>}</div></section>
        <section className="reading-footer"><Mark /><div><h3>Good stories are meant to be shared.</h3><p>Return your books within 14 days so another reader can discover them.</p></div><span aria-hidden="true">✦</span></section>
      </>}
      {page === 'Loans' && <section className="history-panel">
        <div className="history-tools">
          <label className="search-label">Search your loans<input type="search" placeholder="Title, author, or ISBN" value={query} onChange={e => setQuery(e.target.value)} /></label>
          <label className="history-toggle"><input type="checkbox" checked={showHistory} onChange={e => setShowHistory(e.target.checked)} />Show history</label>
        </div>
        <p className="result-count" aria-live="polite">{matches.length} {showHistory ? '' : 'current '}{matches.length === 1 ? 'loan' : 'loans'} found</p>
        <div className="table-scroll"><table>
          <caption className="sr-only">{showHistory ? 'Current loans and borrowing history' : 'Your current loans'}</caption>
          <thead><tr><th scope="col">Book</th><th scope="col">Checked out</th><th scope="col">Due date</th>{showHistory && <th scope="col">Returned</th>}<th scope="col">Status</th></tr></thead>
          <tbody>{matches.map(loan => <tr key={loan.reserve_id}><td><strong>{loan.title}</strong><small>{loan.author} · {loan.ISBN}</small></td><td>{formatDate(loan.reserve_date)}</td><td>{formatDate(loan.due_date)}</td>{showHistory && <td>{loan.return_date ? formatDate(loan.return_date) : '—'}</td>}<td><Status loan={loan} /></td></tr>)}</tbody>
        </table></div>
        {!matches.length && <p className="empty-state">{query ? 'No loans match your search. Try another title, author, or ISBN.' : showHistory ? 'You have no loans yet.' : 'You have no current loans. Select Show history to see past checkouts.'}</p>}
      </section>}
      {page === 'My profile' && <section className="profile-panel"><div className="profile-intro"><span className="avatar large">{reader.name[0]}</span><h2>{reader.name}</h2><p className="muted">Library reader #{reader.reader_id}</p></div><dl>{[['Full name', reader.name], ['Email address', reader.email], ['Phone number', reader.phone_no], ['Address', reader.address]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not provided'}</dd></div>)}</dl><p className="profile-help">Need to update your details? Ask your librarian to update your member record.</p></section>}
      <SearchBooks demo={demo} visible={page === 'Search books'} />
      <footer className="dashboard-footer"><span>CHAPTER / LIBRARY MANAGEMENT SYSTEM</span><span>A place for every reader.</span></footer>
      </main></div>
  </div>
}

export default function App() {
  const [session, setSession] = useState(null)
  const [checking, setChecking] = useState(true)
  const [sessionError, setSessionError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    let active = true
    getAccount(controller.signal, false)
      .then(account => { if (active) setSession({ account, demo: false }) })
      .catch(error => {
        if (active && error.status !== 401) setSessionError('Could not reconnect to the library service. Check that the Python server is running, then sign in again.')
      })
      .finally(() => { clearTimeout(timeout); if (active) setChecking(false) })
    return () => { active = false; clearTimeout(timeout); controller.abort() }
  }, [])

  useEffect(() => {
    function expired() {
      setSession(null)
      setSessionError('Your session has expired. Please sign in again.')
    }
    window.addEventListener('library:session-expired', expired)
    return () => window.removeEventListener('library:session-expired', expired)
  }, [])

  if (checking) return <main className="session-loading" role="status"><Brand /><p>Opening your library…</p></main>
  return session
    ? <Dashboard account={session.account} demo={session.demo} onLogout={() => { setSession(null); setSessionError('') }} />
    : <Login key={sessionError} initialError={sessionError} onLogin={(account, demo) => { setSessionError(''); setSession({ account, demo }) }} />
}
