import Mark from '../../components/BrandMark.jsx'
import BookCover from '../../components/BookCover.jsx'
import Status from '../../components/LoanStatus.jsx'
import { formatDate } from '../../utils/dates.js'

export default function ReaderOverview({ active, overdue, returned, sortedActive, onViewBooks }) {
  return (
    <>
      <div className="stats-grid">
        {[
          ['Currently borrowed', active.length, 'Books in your hands', '01'],
          [
            'Overdue books',
            overdue.length,
            overdue.length ? 'A return is due' : 'You’re all caught up',
            '02',
          ],
          ['Books returned', returned.length, 'Chapters completed', '03'],
        ].map(([label, value, note, number]) => (
          <section className="stat-card" key={label}>
            <div>
              <span>{label}</span>
              <span className="stat-number">{number}</span>
            </div>
            <strong>{String(value).padStart(2, '0')}</strong>
            <small>{note}</small>
          </section>
        ))}
      </div>
      {overdue.length > 0 && (
        <div className="return-notice">
          <span className="notice-icon" aria-hidden="true">
            !
          </span>
          <div>
            <strong>A small reminder for your next library visit.</strong>
            <p>
              {overdue.length} {overdue.length === 1 ? 'book is' : 'books are'} overdue. Please
              return {overdue.length === 1 ? 'it' : 'them'} to your librarian.
            </p>
          </div>
          <button className="text-button" onClick={onViewBooks}>
            View books →
          </button>
        </div>
      )}
      <section>
        <div className="section-heading">
          <div>
            <h2>
              On your bookshelf <span>{active.length}</span>
            </h2>
            <p className="muted">Your current checkouts, ordered by due date.</p>
          </div>
          <button className="text-button" onClick={onViewBooks}>
            View books ↗
          </button>
        </div>
        <div className="books-grid">
          {sortedActive.length ? (
            sortedActive.map((loan) => (
              <article className="loan-card" key={loan.reserve_id}>
                <div className="cover-stage">
                  <BookCover book={loan} />
                </div>
                <div className="loan-details">
                  <span className="genre">{loan.genre || 'Library collection'}</span>
                  <h3>{loan.title}</h3>
                  <p className="muted">{loan.author}</p>
                  <div className="loan-date">
                    <span>Due {formatDate(loan.due_date)}</span>
                    <Status loan={loan} />
                  </div>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-state">
              <h3>Your bookshelf is ready for a new story.</h3>
              <p>Visit your librarian to check out your next book.</p>
            </div>
          )}
        </div>
      </section>
      <section className="reading-footer">
        <Mark />
        <div>
          <h3>Good stories are meant to be shared.</h3>
          <p>Return your books within 14 days so another reader can discover them.</p>
        </div>
        <span aria-hidden="true">✦</span>
      </section>
    </>
  )
}
