// Catalog counts refer to physical copies, excluding active loans and copies in repair.
export function countAvailable(copies, loans, ISBN) {
  return copies.filter(
    (copy) =>
      copy.ISBN === ISBN &&
      copy.copy_condition !== 'REPAIR' &&
      !loans.some((loan) => loan.copy_id === copy.copy_id && !loan.return_date),
  ).length
}

export function matchesBook(book, query, field = 'all') {
  const value = query.trim().toLowerCase()
  const fields = field === 'all' ? [book.title, book.author, book.ISBN] : [book[field]]
  return fields.some((text) =>
    String(text || '')
      .toLowerCase()
      .includes(value),
  )
}

export function reservationError(book, holds) {
  if (book.available_copies > 0)
    return 'Copies are available. Visit your librarian to check one out.'
  if (holds.some((hold) => hold.ISBN === book.ISBN && hold.status === 'WAITING'))
    return 'You already have a hold on this book.'
  return ''
}
