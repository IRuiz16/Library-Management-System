import { request } from './client.js'

export function getLibrarianDashboard(signal, notifyExpiration = true) {
  return request('/librarian/dashboard', { signal, notifyExpiration })
}

export function getOverdueLoans(signal) {
  return request('/librarian/overdue', { signal })
}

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

export function getBooksNeedingInspection(signal) {
  return request('/librarian/inspection', { signal })
}

export function getAllStaff(signal) {
  return request('/librarian/staff', { signal })
}

export function createStaff(details, signal) {
  return request('/librarian/staff', {
    method: 'POST',
    body: JSON.stringify(details),
    signal,
  })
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

export function checkoutBook(readerId, copyId, signal) {
  return request('/librarian/loans/checkout', {
    method: 'POST',
    body: JSON.stringify({ reader_id: readerId, copy_id: copyId }),
    signal,
  })
}

export function returnBook(reserveId, signal) {
  return request(`/librarian/loans/${reserveId}/return`, { method: 'POST', signal })
}

export function getAvailableCopies(ISBN, signal) {
  return request(`/librarian/copies/available?ISBN=${encodeURIComponent(ISBN)}`, { signal })
}

export function searchLibrarianHolds(query, signal) {
  return request(`/librarian/holds/active?q=${encodeURIComponent(query)}`, {
    signal,
  })
}
