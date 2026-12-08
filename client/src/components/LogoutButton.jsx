export default function LogoutButton({ onLogout, busy = false }) {
  return (
    <button
      type="button"
      className="signout"
      onClick={onLogout}
      disabled={busy}
      aria-label="Log out"
      aria-busy={busy}
    >
      {busy ? 'Logging out…' : 'Log out'}
    </button>
  )
}
