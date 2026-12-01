import LogoutButton from './LogoutButton'

export default function DashboardHeader({
  title,
  page,
  onLogout,
  logoutBusy
}) {
  return (
    <header className="topbar">
      <span>
        {title} <span className="breadcrumb">/ {page}</span>
      </span>

      <div className="topbar-actions">
        <span className="today">
          {new Date().toLocaleDateString(undefined, {
            weekday: 'short',
            month: 'long',
            day: 'numeric'
          })}
        </span>

        <LogoutButton onLogout={onLogout} busy={logoutBusy} />
      </div>
    </header>
  )
}