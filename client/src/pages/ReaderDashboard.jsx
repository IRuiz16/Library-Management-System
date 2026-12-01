import { useState } from 'react'
import { signOut } from '../api'
import { daysUntil, formatDate } from '../utils/data'
import Brand, { Mark } from '../components/Brand'
import DashboardHeader from '../components/DashboardHeader'
import Status from '../components/Status'
import BookCover from '../components/BookCover'
import SearchBooks from '../components/SearchBooks'
import LogoutButton from '../components/LogoutButton'

export default function ReaderDashboard({ account, demo, onLogout }) {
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
  return <div className="app-shell"><aside className="sidebar"><Brand /><p className="nav-label">MY LIBRARY</p><nav aria-label="Main navigation">{['Overview', 'Search books', 'Loans', 'My profile'].map((item, index) => <button key={item} className={page === item ? 'nav-item selected' : 'nav-item'} onClick={() => setPage(item)} aria-current={page === item ? 'page' : undefined}><span className="nav-symbol" aria-hidden="true">{['▦', '⌕', '◷', '♙'][index]}</span>{item}{page === item && <span className="nav-dot" />}</button>)}</nav><div className="sidebar-note"><span className="eyebrow">A FRIENDLY REMINDER</span><h3>Enjoy every chapter.</h3><p>Books are borrowed for 14 days. Return your copies to the library to keep the stories moving.</p></div><div className="sidebar-account"><span className="avatar">{reader.name[0]}</span><div><strong>{reader.name}</strong><small>Reader #{reader.reader_id}</small></div><LogoutButton onLogout={logout} busy={logoutBusy} /></div></aside>
    <div className="workspace"><DashboardHeader title="My library" page={page} onLogout={logout} logoutBusy={logoutBusy} />
      <main className="dashboard-main" id="main-content">{demo && <div className="demo-banner"><span><strong>Demo account</strong> · You’re viewing fictional library records.</span><button onClick={logout}>Exit demo <span aria-hidden="true">↗</span></button></div>}{error && <p role="alert" className="error-message">{error}</p>}
      <div className="page-heading"><div><span className="eyebrow">YOUR READING SPACE</span><h1>{page === 'Overview' ? `Hello, ${reader.name.split(' ')[0]}.` : page === 'Search books' ? 'Your next great read.' : page === 'Loans' ? 'Your loans.' : 'Your library profile.'}</h1><p className="muted">{page === 'Overview' ? 'A new day, another chapter. Here’s your library at a glance.' : page === 'Search books' ? 'Search the collection, check availability, and place holds on unavailable books.' : page === 'Loans' ? showHistory ? 'Current and past checkouts, all in one place.' : 'Your current checkouts and due dates. Show history to include returned books.' : 'The details associated with your reader account.'}</p></div><span className="reader-tag">READER PORTAL</span></div>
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