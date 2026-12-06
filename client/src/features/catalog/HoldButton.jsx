export default function HoldButton({
  book,
  holdsReady,
  pending,
  isHeld,
  onPlaceHold,
  holdBlocked,
}) {
  if (book.available_copies > 0)
    return <p className="checkout-help">Visit your librarian to borrow an available copy.</p>
  if (!holdsReady) return null
  return (
    <button
      className="button primary reserve-button"
      disabled={Boolean(pending) || isHeld || holdBlocked}
      onClick={() => onPlaceHold(book)}
    >
      {pending === book.ISBN
        ? 'Placing hold...'
        : isHeld
          ? 'On hold'
          : holdBlocked
            ? 'Holds unavailable: fines $5.00 or more'
            : 'Place hold'}
    </button>
  )
}
