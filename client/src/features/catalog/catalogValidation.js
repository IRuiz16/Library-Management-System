export function validCatalog(value) {
  return (
    Array.isArray(value) &&
    value.every(
      (book) =>
        typeof book.ISBN === 'string' &&
        typeof book.title === 'string' &&
        typeof book.author === 'string' &&
        typeof book.summary === 'string' &&
        Number.isInteger(book.available_copies) &&
        Number.isInteger(book.total_copies) &&
        book.available_copies >= 0 &&
        book.total_copies >= book.available_copies,
    )
  )
}
export function validHolds(value) {
  return (
    Array.isArray(value) &&
    value.every(
      (hold) =>
        hold &&
        typeof hold.ISBN === 'string' &&
        hold.status === 'WAITING' &&
        hold.hold_id != null &&
        Number.isInteger(hold.queue_position) &&
        hold.queue_position > 0,
    )
  )
}
