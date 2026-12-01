export default function Availability({ book }) {
  return (
    <span className={`badge ${book.available_copies ? 'active' : 'overdue'}`}>
      {book.available_copies
        ? `${book.available_copies} ${book.available_copies === 1 ? 'copy' : 'copies'} available`
        : 'No copies available'}
    </span>
  )
}
