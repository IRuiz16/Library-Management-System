import { useState } from 'react'
import { registerAccount, signIn, signInLibrarian } from '../../api/auth.js'
import { createDemoAccount, createLibrarianDemoAccount } from '../../data/demoAccounts.js'
import Brand from '../../components/Brand.jsx'

export default function Login({ onLogin, initialError = '' }) {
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
      let type = 'reader'
      let account

      if (registering) {
        account = await registerAccount(
          {
            name: name.trim(),
            email: email.trim(),
            password,
            phone_no: phone.trim() || null,
            address: address.trim() || null,
          },
          controller.signal,
        )
      } else if (/^\d+$/.test(email.trim())) {
        type = 'librarian'
        account = await signInLibrarian(email.trim(), password, controller.signal)
      } else {
        try {
          account = await signInLibrarian(email.trim(), password, controller.signal)
          type = 'librarian'
        } catch (err) {
          if (err.status !== 401) throw err
          account = await signIn(email.trim(), password, controller.signal)
          type = 'reader'
        }
      }

      onLogin({ type, account }, false)
    } catch (err) {
      setError(
        err.name === 'AbortError'
          ? 'The request timed out. Please try again.'
          : err instanceof TypeError
            ? 'Unable to reach the library service. Please try again.'
            : err.message,
      )
    } finally {
      clearTimeout(timeout)
      setBusy(false)
      setPassword('')
      setConfirmation('')
    }
  }
  return (
    <main className="login-layout">
      <section className="welcome-panel">
        <Brand />
        <div className="welcome-copy">
          <span className="eyebrow light">YOUR NEXT CHAPTER STARTS HERE</span>
          <h1>
            A little curiosity.
            <br />A whole world <br />
            <em>to discover.</em>
          </h1>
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
          <h2>{registering ? 'Start your next chapter.' : 'Good to see you.'}</h2>
          <p className="muted">
            {registering
              ? 'Create your reader account to join the library.'
              : 'Sign in to pick up where you left off.'}
          </p>
          <form onSubmit={submit}>
            {registering && (
              <>
                <label htmlFor="full-name">Full name</label>
                <input
                  id="full-name"
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={busy}
                />
              </>
            )}
            <label htmlFor="email">
              {registering ? 'Email address' : 'Email address or librarian ID'}
            </label>
            <input
              id="email"
              name="email"
              type={registering ? 'email' : 'text'}
              placeholder={registering ? 'you@example.com' : 'Email address or librarian ID'}
              autoComplete="username"
              required
              maxLength={120}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
            <label htmlFor="password">Password</label>
            <div className="password-field">
              <input
                id="password"
                name="password"
                type={visible ? 'text' : 'password'}
                placeholder={registering ? 'At least 8 characters' : 'Enter your password'}
                autoComplete={registering ? 'new-password' : 'current-password'}
                minLength={registering ? 8 : 1}
                maxLength={128}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setVisible(!visible)}
                aria-label={visible ? 'Hide password' : 'Show password'}
                aria-pressed={visible}
              >
                {visible ? 'Hide' : 'Show'}
              </button>
            </div>
            {registering && (
              <>
                <label htmlFor="confirm-password">Confirm password</label>
                <input
                  id="confirm-password"
                  type={visible ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  maxLength={128}
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  disabled={busy}
                />
                <label htmlFor="phone">
                  Phone number <span className="optional-label">(optional)</span>
                </label>
                <input
                  id="phone"
                  name="phone_no"
                  type="tel"
                  autoComplete="tel"
                  maxLength={25}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={busy}
                />
                <label htmlFor="address">
                  Address <span className="optional-label">(optional)</span>
                </label>
                <input
                  id="address"
                  name="address"
                  autoComplete="street-address"
                  maxLength={160}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  disabled={busy}
                />
              </>
            )}
            <p className="form-help">
              {registering
                ? 'Your account will be saved to the library database.'
                : 'Forgot your password? Contact your librarian.'}
            </p>
            {error && (
              <p role="alert" className="error-message">
                {error}
              </p>
            )}
            <button className="button primary full" disabled={busy}>
              {busy
                ? registering
                  ? 'Creating account…'
                  : 'Signing in…'
                : registering
                  ? 'Create account'
                  : 'Sign in'}
              <span aria-hidden="true">↗</span>
            </button>
          </form>
          <p className="auth-switch">
            {registering ? 'Already have an account?' : 'New to the library?'}{' '}
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                setRegistering(!registering)
                setError('')
                setPassword('')
                setConfirmation('')
                setVisible(false)
              }}
            >
              {registering ? 'Back to sign in' : 'Create an account'}
            </button>
          </p>
          <div className="divider">
            <span>Take a look around</span>
          </div>
          <button
            className="button secondary full"
            disabled={busy}
            onClick={() => onLogin({ type: 'reader', account: createDemoAccount() }, true)}
          >
            Explore demo account <span aria-hidden="true">→</span>
          </button>
          <button
            className="button secondary full"
            disabled={busy}
            onClick={() =>
              onLogin({ type: 'librarian', account: createLibrarianDemoAccount() }, true)
            }
          >
            Librarian demo
          </button>
          <p className="demo-note">Demo mode uses fictional records. No library account needed.</p>
        </div>
        <p className="login-bottom">
          Library Database Management System <span>01 / READER ACCESS</span>
        </p>
      </section>
    </main>
  )
}
