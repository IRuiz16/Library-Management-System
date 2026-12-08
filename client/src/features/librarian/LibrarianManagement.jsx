import { useEffect, useState } from 'react'
import { getAllStaff, createStaff } from '../../api/librarian.js'

export default function LibrarianManagement({ demo }) {
  const [staff, setStaff] = useState([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(!demo)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadStaff(signal) {
    try {
      const data = await getAllStaff(signal)
      if (!signal?.aborted) {
        setStaff(data)
        setError('')
      }
    } catch (err) {
      if (err.name !== 'AbortError' && !signal?.aborted) {
        setError(err.message || 'Unable to load staff members.')
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    if (demo) return

    const controller = new AbortController()
    getAllStaff(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setStaff(data)
          setError('')
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message || 'Unable to load staff members.')
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [demo])

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setError('')
    setSuccess('')

    if (!name.trim() || !email.trim() || !password) {
      setError('Please fill in all fields.')
      return
    }

    try {
      setSubmitting(true)

      const created = await createStaff({
        name: name.trim(),
        email: email.trim(),
        password,
      })

      setName('')
      setEmail('')
      setPassword('')
      setSuccess(
        `Staff member created successfully. Sign in with ${created.email} or login ID ${created.login_id}.`,
      )

      await loadStaff()
    } catch (err) {
      setError(err.message || 'Unable to create staff member.')
    } finally {
      setSubmitting(false)
    }
  }

  if (demo) {
    return (
      <div className="history-panel">
        <h2>Staff Management</h2>
        <p className="muted">
          Staff management is unavailable in demo mode. Sign in with a staff account to manage
          library staff.
        </p>
      </div>
    )
  }

  return (
    <div>
      <section className="history-panel" style={{ marginBottom: '24px' }}>
        <h2>Create Staff Account</h2>
        <p className="muted">Create a new account for a library staff member.</p>

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gap: '14px', maxWidth: '500px' }}>
            <label>
              Staff Name
              <input
                maxLength={80}
                disabled={submitting}
                autoComplete="name"
                id="staff-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter full name"
                required
                style={{ display: 'block', width: '100%', marginTop: '6px' }}
              />
            </label>

            <label>
              Email
              <input
                maxLength={120}
                disabled={submitting}
                autoComplete="email"
                id="staff-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Enter email address"
                required
                style={{ display: 'block', width: '100%', marginTop: '6px' }}
              />
            </label>

            <label>
              Password
              <input
                minLength={8}
                maxLength={128}
                disabled={submitting}
                autoComplete="new-password"
                id="staff-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Create a password"
                required
                style={{ display: 'block', width: '100%', marginTop: '6px' }}
              />
            </label>

            <div>
              <button type="submit" disabled={submitting}>
                {submitting ? 'Creating...' : 'Create Staff Account'}
              </button>
            </div>
          </div>
        </form>

        {error && (
          <p role="alert" style={{ color: '#d9534f', marginTop: '12px' }}>
            {error}
          </p>
        )}

        {success && (
          <p role="status" style={{ color: 'green', marginTop: '12px' }}>
            {success}
          </p>
        )}
      </section>

      <section className="history-panel">
        <h2>Current Staff</h2>

        {loading ? (
          <p className="muted">Loading staff members...</p>
        ) : staff.length === 0 ? (
          <p className="muted">No staff members found.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Staff ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Login ID</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => (
                  <tr key={member.staff_id}>
                    <td>{member.staff_id}</td>
                    <td>{member.name}</td>
                    <td>{member.email}</td>
                    <td>{member.login_id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
