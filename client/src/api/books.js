import { request, managementRequest } from './client.js'

export function getCatalog(signal) {
  return request('/books', { signal })
}

export function getBook(ISBN, signal) {
  return managementRequest(`/books/${encodeURIComponent(ISBN)}`, { signal })
}

export function getBookOptions(signal) {
  return managementRequest('/librarian/books/options', { signal })
}

export function createBook(book, signal) {
  return managementRequest('/librarian/books', {
    method: 'POST',
    body: JSON.stringify(book),
    signal,
  })
}

export function updateBook(ISBN, changes, signal) {
  return managementRequest(`/librarian/books/${encodeURIComponent(ISBN)}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
    signal,
  })
}

export function deleteBook(ISBN, signal) {
  return managementRequest(`/librarian/books/${encodeURIComponent(ISBN)}`, {
    method: 'DELETE',
    signal,
  })
}

export function getBookCopies(ISBN, signal) {
  return managementRequest(`/librarian/books/${encodeURIComponent(ISBN)}/copies`, { signal })
}

export function createCopy(ISBN, copy, signal) {
  return managementRequest(`/librarian/books/${encodeURIComponent(ISBN)}/copies`, {
    method: 'POST',
    body: JSON.stringify(copy),
    signal,
  })
}

export function updateCopy(ISBN, copyId, changes, signal) {
  return managementRequest(`/librarian/books/${encodeURIComponent(ISBN)}/copies/${copyId}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
    signal,
  })
}

export function deleteCopy(ISBN, copyId, signal) {
  return managementRequest(`/librarian/books/${encodeURIComponent(ISBN)}/copies/${copyId}`, {
    method: 'DELETE',
    signal,
  })
}
