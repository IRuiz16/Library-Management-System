export default function BookCover({ loan, small = false }) {
  return (
    <div
      aria-hidden="true"
      className={`book-cover ${loan.color || 'sage'} ${small ? 'small' : ''}`}
    >
      <span>CHAPTER COLLECTION</span>
      <strong>{loan.title}</strong>
      <i />
      <span>{loan.author}</span>
    </div>
  )
}