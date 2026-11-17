// Set VITE_API_BASE_URL when your Python API implements this contract.
const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')
export const apiConfigured = Boolean(baseUrl)

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    credentials: 'include',
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!response.ok) {
    if (response.status === 401) throw new Error('Your email or password was not accepted. Please try again.')
    throw new Error('The library service could not complete your request. Please try again.')
  }
  return response.status === 204 ? null : response.json()
}

export async function signIn(email, password, signal) {
  // Passwords only travel to the API and are never saved in browser storage.
  await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }), signal })
  const [reader, loans] = await Promise.all([
    request('/readers/me', { signal }),
    request('/readers/me/loans', { signal }),
  ])
  if (!reader || typeof reader.name !== 'string' || !Array.isArray(loans)) {
    throw new Error('The library service returned an unexpected account format.')
  }
  return { reader, loans }
}
export function signOut() { return request('/auth/logout', { method: 'POST' }) }

export function getCatalog(signal) { return request('/books', { signal }) }
export function getMyReservations(signal) { return request('/readers/me/holds', { signal }) }
export function reserveBook(ISBN, signal) {
  return request('/readers/me/holds', { method: 'POST', body: JSON.stringify({ ISBN }), signal })
}
