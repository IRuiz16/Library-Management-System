export default function BookCover({ book, small = false }) {
  return (
    <div
      aria-hidden="true"
      className={`book-cover ${book.color || 'sage'} ${small ? 'small' : ''}`}
    >
      <span>CHAPTER COLLECTION</span>
      <strong>{book.title}</strong>
      <i />
      <span>{book.author}</span>
    </div>
  )
}
