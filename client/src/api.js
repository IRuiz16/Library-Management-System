// Vite proxies /api to Python locally. Override only for another deployment.
const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

async function request(path, options = {}) {
  const { notifyExpiration = true, ...fetchOptions } = options
  const response = await fetch(`${baseUrl}${path}`, {
    credentials: 'include',
    ...fetchOptions,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const detail = Array.isArray(body.detail)
      ? body.detail.map(item => `${item.loc?.at(-1) || 'Input'}: ${item.msg}`).join(' ')
      : body.detail
    if (response.status === 401 && notifyExpiration && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('library:session-expired'))
    }
    const error = new Error(typeof detail === 'string' ? detail : 'The library service could not complete your request. Please try again.')
    error.status = response.status
    throw error
  }
  return response.status === 204 ? null : response.json()
}

export async function getAccount(signal, notifyExpiration = true) {
  const reader = await request('/readers/me', { signal, notifyExpiration })
  const loans = await request('/readers/me/loans', { signal, notifyExpiration })
  if (!reader || typeof reader.name !== 'string' || !Array.isArray(loans)) {
    throw new Error('The library service returned an unexpected account format.')
  }
  return { reader, loans }
}
export async function signIn(email, password, signal) {
  await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }), signal })
  return getAccount(signal)
}

export async function registerAccount(details, signal) {
  await request('/auth/register', { method: 'POST', body: JSON.stringify(details), signal })
  try {
    return await getAccount(signal)
  } catch (error) {
    if (error.status !== 401) {
      throw new Error('Your account was created, but its details could not be loaded. Please try signing in with your new account.')
    }
    throw error
  }
}

export function signOut() {
  return request('/auth/logout', { method: 'POST', signal: AbortSignal.timeout(15000) })
}

export function getCatalog(signal) { return request('/books', { signal }) }
export function getMyReservations(signal) { return request('/readers/me/holds', { signal }) }
export function reserveBook(ISBN, signal) {
  return request('/readers/me/holds', { method: 'POST', body: JSON.stringify({ ISBN }), signal })
}
