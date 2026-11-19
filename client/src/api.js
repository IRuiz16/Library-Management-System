
const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')
export const apiConfigured = Boolean(baseUrl)

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('You are not authorized. Please log in again.')
    }

    throw new Error('The library service could not complete your request. Please try again.')
  }

  return response.status === 204 ? null : response.json()
}

// READER LOGIN
export async function signIn(email, password, signal) {
  await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
    signal,
  })

  const [reader, loans] = await Promise.all([
    request('/readers/me', { signal }),
    request('/readers/me/loans', { signal }),
  ])

  if (!reader || typeof reader.name !== 'string' || !Array.isArray(loans)) {
    throw new Error('The library service returned an unexpected account format.')
  }

  return { reader, loans }
}

// LIBRARIAN LOGIN
export async function signInLibrarian(loginId, password, signal) {
  await request('/librarian/login', {
    method: 'POST',
    body: JSON.stringify({
      login_id: Number(loginId),
      password,
    }),
    signal,
  })

  return request('/librarian/dashboard', { signal })
}

// LOGOUT
export function signOut(type = 'reader') {
  return type === 'librarian'
    ? request('/librarian/logout', { method: 'POST' })
    : request('/auth/logout', { method: 'POST' })
}

// BOOKS
export function getCatalog(signal) {
  return request('/books', { signal })
}

// READER RESERVATIONS
export function getMyReservations(signal) {
  return request('/readers/me/holds', { signal })
}

export function reserveBook(ISBN, signal) {
  return request('/readers/me/holds', {
    method: 'POST',
    body: JSON.stringify({ ISBN }),
    signal,
  })
}

// LIBRARIAN DASHBOARD
export function getLibrarianDashboard(signal) {
  return request('/librarian/dashboard', { signal })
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

export function searchLibrarianCatalog(query, signal) {
  return request(`/librarian/search/catalog?q=${encodeURIComponent(query)}`, { signal })
}

export function searchLibrarianLoans(query, signal) {
  return request(`/librarian/search/loans?q=${encodeURIComponent(query)}`, { signal })
}

export function searchLibrarianMembers(query, signal) {
  return request(`/librarian/search/members?q=${encodeURIComponent(query)}`, { signal })
}