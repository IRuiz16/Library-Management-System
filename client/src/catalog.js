// Catalog counts refer to physical copies, excluding active loans and copies in repair.
export function countAvailable(copies, loans, ISBN) {
  return copies.filter(copy => copy.ISBN === ISBN && copy.copy_condition !== 'REPAIR' &&
    !loans.some(loan => loan.copy_id === copy.copy_id && !loan.return_date)).length
}

export function matchesBook(book, query, field = 'all') {
  const value = query.trim().toLowerCase()
  const fields = field === 'all' ? [book.title, book.author, book.ISBN] : [book[field]]
  return fields.some(text => String(text || '').toLowerCase().includes(value))
}

export function reservationError(book, holds) {
  if (book.available_copies > 0) return 'Copies are available. Visit your librarian to check one out.'
  if (holds.some(hold => hold.ISBN === book.ISBN && hold.status === 'WAITING')) return 'You already have a reservation for this book.'
  return ''
}

export function createDemoCatalog() {
  return [
    { ISBN: '9780141439518', title: 'Pride and Prejudice', author: 'Jane Austen', genre: 'Classic fiction', color: 'sage', publisher: 'Penguin Classics', publication_year: 2003, total_copies: 4, available_copies: 2, summary: 'Elizabeth Bennet navigates family expectations, social class, and her changing impressions of the reserved Mr. Darcy. A witty novel about first impressions, independence, and love.' },
    { ISBN: '9780441478125', title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', genre: 'Science fiction', color: 'rust', publisher: 'Ace Books', publication_year: 1987, total_copies: 3, available_copies: 0, summary: 'An envoy travels to the icy planet Gethen to invite its people into an interplanetary alliance. His journey becomes an exploration of trust, cultural difference, identity, and the limits of his own assumptions.' },
    { ISBN: '9780143127741', title: 'The Body Keeps the Score', author: 'Bessel van der Kolk', genre: 'Nonfiction', color: 'blue', publisher: 'Penguin Books', publication_year: 2015, total_copies: 3, available_copies: 1, summary: 'An examination of how traumatic experiences can affect the mind and body, drawing on clinical practice and research to discuss approaches to recovery.' },
    { ISBN: '9780547928227', title: 'The Hobbit', author: 'J. R. R. Tolkien', genre: 'Fantasy', color: 'gold', publisher: 'Mariner Books', publication_year: 2012, total_copies: 5, available_copies: 0, summary: 'Bilbo Baggins leaves his comfortable home with a company of dwarves on a quest to reclaim their mountain kingdom from a dragon. Along the way, he discovers unexpected courage and a mysterious ring.' },
    { ISBN: '9780141439570', title: 'The Picture of Dorian Gray', author: 'Oscar Wilde', genre: 'Classic fiction', color: 'sage', publisher: 'Penguin Classics', publication_year: 2003, total_copies: 2, available_copies: 2, summary: 'A young man wishes that his portrait would age in his place. As he pursues beauty and pleasure, the hidden painting reveals the consequences of his choices.' },
    { ISBN: '9780143111597', title: 'The Ocean at the End of the Lane', author: 'Neil Gaiman', genre: 'Fantasy', color: 'blue', publisher: 'Penguin Books', publication_year: 2019, total_copies: 2, available_copies: 1, summary: 'Returning to his childhood neighborhood, a man recalls a remarkable friendship and the strange forces that entered his ordinary world. A story about memory, childhood, and the boundaries between the familiar and the fantastic.' },
  ]
}
