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
    if (response.status === 401 && notifyExpiration && !path.startsWith('/auth/') && path !== '/librarian/login') {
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
      throw new Error('Your account was created, but its details could not be loaded. Please try signing in with your new account.', { cause: error })
    }
    throw error
  }
}

// LIBRARIAN LOGIN
export async function signInLibrarian(identifier, password, signal) {
  await request('/librarian/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier,
      password,
    }),
    signal,
  })

  return request('/librarian/dashboard', { signal })
}

// LOGOUT
export function signOut(type = 'reader') {
  return type === 'librarian'
    ? request('/librarian/logout', { method: 'POST', signal: AbortSignal.timeout(15000) })
    : request('/auth/logout', { method: 'POST', signal: AbortSignal.timeout(15000) })
}

// BOOKS
export function getCatalog(signal) {
  return request('/books', { signal })
}

// READER HOLDS
export function getMyHolds(signal) {
  return request('/readers/me/holds', { signal })
}

export function placeBookHold(ISBN, signal) {
  return request('/readers/me/holds', {
    method: 'POST',
    body: JSON.stringify({ ISBN }),
    signal,
  })
}

export function cancelBookHold(holdId, signal) {
  return request(`/readers/me/holds/${holdId}`, { method: 'DELETE', signal })
}

// LIBRARIAN DASHBOARD
export function getLibrarianDashboard(signal, notifyExpiration = true) {
  return request('/librarian/dashboard', { signal, notifyExpiration })
}

// LIBRARIAN LOANS
export function getOverdueLoans(signal) {
  return request('/librarian/overdue', { signal })
}

// LIBRARIAN REPORTS
export function getMostBorrowedBooks(signal) {
  return request('/librarian/reports/most-borrowed', { signal })
}

export function getPopularGenres(signal) {
  return request('/librarian/reports/genres', { signal })
}

export function getReaderBorrowingReport(signal) {
  return request('/librarian/reports/readers', { signal })
}

export function getStaffActivity(signal) {
  return request('/librarian/reports/staff-activity', { signal })
}

// LIBRARIAN MANAGEMENT
export function getBooksNeedingInspection(signal) {
  return request('/librarian/inspection', { signal })
}

export function getAllStaff(signal) {
  return request('/librarian/staff', { signal })
}

export function createStaff(staff, signal) {
  return request('/librarian/staff', {method: 'POST', body: JSON.stringify(staff), signal,})
}

export function searchLibrarianCatalog(query, signal) {
  return request(`/librarian/search/catalog?q=${encodeURIComponent(query)}`, { signal })
}

export function searchLibrarianLoans(query, signal) {
  return request(`/librarian/search/loans?q=${encodeURIComponent(query)}`, { signal })
}

export function searchLibrarianMembers(query, signal) {
  return request(`/librarian/search/members?q=${encodeURIComponent(query)}`, { signal })
}

function manage(path, options = {}) {
  const timeout = AbortSignal.timeout(15000)
  return request(path, { ...options, signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout })
}

export function getBook(ISBN, signal) { return manage(`/books/${encodeURIComponent(ISBN)}`, { signal }) }
export function getBookOptions(signal) { return manage('/librarian/books/options', { signal }) }
export function createBook(book, signal) { return manage('/librarian/books', { method: 'POST', body: JSON.stringify(book), signal }) }
export function updateBook(ISBN, changes, signal) { return manage(`/librarian/books/${encodeURIComponent(ISBN)}`, { method: 'PATCH', body: JSON.stringify(changes), signal }) }
export function deleteBook(ISBN, signal) { return manage(`/librarian/books/${encodeURIComponent(ISBN)}`, { method: 'DELETE', signal }) }
export function getBookCopies(ISBN, signal) { return manage(`/librarian/books/${encodeURIComponent(ISBN)}/copies`, { signal }) }
export function createCopy(ISBN, copy, signal) { return manage(`/librarian/books/${encodeURIComponent(ISBN)}/copies`, { method: 'POST', body: JSON.stringify(copy), signal }) }
export function updateCopy(ISBN, copyId, changes, signal) { return manage(`/librarian/books/${encodeURIComponent(ISBN)}/copies/${copyId}`, { method: 'PATCH', body: JSON.stringify(changes), signal }) }
export function deleteCopy(ISBN, copyId, signal) { return manage(`/librarian/books/${encodeURIComponent(ISBN)}/copies/${copyId}`, { method: 'DELETE', signal }) }
