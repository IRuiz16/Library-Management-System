import Brand from './components/Brand.jsx'
import Login from './features/auth/Login.jsx'
import useSession from './features/auth/useSession.js'
import ReaderDashboard from './features/reader/ReaderDashboard.jsx'
import LibrarianDashboard from './features/librarian/LibrarianDashboard.jsx'

export default function App() {
  const { session, checking, sessionError, handleLogin, handleLogout } = useSession()

  if (checking) {
    return (
      <main className="session-loading" role="status">
        <Brand />
        <p>Opening your library…</p>
      </main>
    )
  }

  if (!session) {
    return <Login key={sessionError} initialError={sessionError} onLogin={handleLogin} />
  }

  const Dashboard = session.type === 'librarian' ? LibrarianDashboard : ReaderDashboard
  return <Dashboard account={session.account} demo={session.demo} onLogout={handleLogout} />
}
