// Fictional demonstration records; these never read or update MySQL.
const day = 86400000
export function daysFromToday(offset) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
export function daysUntil(value) {
  return Math.round((new Date(`${value}T12:00:00`) - new Date(`${daysFromToday(0)}T12:00:00`)) / day)
}
export function formatDate(value) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}
export function createDemoAccount() {
  return {
    reader: { reader_id: 1001, name: 'Alex Morgan', email: 'alex@example.com', phone_no: '(414) 555-0100', address: 'Milwaukee, WI' },
    loans: [
      { reserve_id: 1, ISBN: '9780141439518', title: 'Pride and Prejudice', author: 'Jane Austen', genre: 'Classic fiction', reserve_date: daysFromToday(-10), due_date: daysFromToday(4), return_date: null, color: 'sage' },
      { reserve_id: 2, ISBN: '9780441478125', title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', genre: 'Science fiction', reserve_date: daysFromToday(-16), due_date: daysFromToday(-2), return_date: null, color: 'rust' },
      { reserve_id: 3, ISBN: '9780143127741', title: 'The Body Keeps the Score', author: 'Bessel van der Kolk', genre: 'Nonfiction', reserve_date: daysFromToday(-6), due_date: daysFromToday(8), return_date: null, color: 'blue' },
      { reserve_id: 4, ISBN: '9780547928227', title: 'The Hobbit', author: 'J. R. R. Tolkien', genre: 'Fantasy', reserve_date: daysFromToday(-30), due_date: daysFromToday(-16), return_date: daysFromToday(-18), color: 'gold' },
    ],
  }
}

export function createLibrarianDemoAccount() {
  return {
    librarian: { librarian_id: 201, name: 'Eleanor Vance', email: 'eleanor.vance@chapterlibrary.org', role: 'Head Librarian', phone_no: '(414) 555-0199', branch: 'Central Main Branch' },
    stats: { totalBooks: 4820, activeLoans: 312, overdueCount: 14, totalReaders: 1245 },
    catalog: [
      { ISBN: '9780141439518', title: 'Pride and Prejudice', author: 'Jane Austen', genre: 'Classic fiction', copiesTotal: 5, copiesAvailable: 2, color: 'sage' },
      { ISBN: '9780441478125', title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', genre: 'Science fiction', copiesTotal: 3, copiesAvailable: 0, color: 'rust' },
      { ISBN: '9780143127741', title: 'The Body Keeps the Score', author: 'Bessel van der Kolk', genre: 'Nonfiction', copiesTotal: 8, copiesAvailable: 4, color: 'blue' },
      { ISBN: '9780547928227', title: 'The Hobbit', author: 'J. R. R. Tolkien', genre: 'Fantasy', copiesTotal: 6, copiesAvailable: 1, color: 'gold' },
      { ISBN: '9780306827631', title: 'Braiding Sweetgrass', author: 'Robin Wall Kimmerer', genre: 'Ecology / Nonfiction', copiesTotal: 4, copiesAvailable: 3, color: 'sage' },
      { ISBN: '9780385547345', title: 'Demon Copperhead', author: 'Barbara Kingsolver', genre: 'Fiction', copiesTotal: 5, copiesAvailable: 2, color: 'rust' }
    ],
    loans: [
      { reserve_id: 1, ISBN: '9780141439518', title: 'Pride and Prejudice', author: 'Jane Austen', readerName: 'Alex Morgan', readerId: 1001, reserve_date: daysFromToday(-10), due_date: daysFromToday(4), return_date: null },
      { reserve_id: 2, ISBN: '9780441478125', title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', readerName: 'Liam Chen', readerId: 1002, reserve_date: daysFromToday(-16), due_date: daysFromToday(-2), return_date: null },
      { reserve_id: 3, ISBN: '9780143127741', title: 'The Body Keeps the Score', author: 'Bessel van der Kolk', readerName: 'Sophia Patel', readerId: 1003, reserve_date: daysFromToday(-6), due_date: daysFromToday(8), return_date: null },
      { reserve_id: 4, ISBN: '9780547928227', title: 'The Hobbit', author: 'J. R. R. Tolkien', readerName: 'Marcus Thorne', readerId: 1004, reserve_date: daysFromToday(-30), due_date: daysFromToday(-16), return_date: daysFromToday(-18) }
    ],
    readers: [
      { reader_id: 1001, name: 'Alex Morgan', email: 'alex@example.com', activeLoans: 1 },
      { reader_id: 1002, name: 'Liam Chen', email: 'liam@example.com', activeLoans: 2 },
      { reader_id: 1003, name: 'Sophia Patel', email: 'sophia@example.com', activeLoans: 1 },
      { reader_id: 1004, name: 'Marcus Thorne', email: 'marcus@example.com', activeLoans: 0 },
      { reader_id: 1005, name: 'Chloe Dubois', email: 'chloe@example.com', activeLoans: 3 }
    ]
  }
}