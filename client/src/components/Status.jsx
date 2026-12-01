import { daysUntil } from '../utils/data'

export default function Status({ loan }) {
  const days = daysUntil(loan.due_date)

  return (
    <span
      className={`badge ${
        loan.return_date
          ? 'returned'
          : days < 0
            ? 'overdue'
            : days <= 3
              ? 'soon'
              : 'active'
      }`}
    >
      {loan.return_date
        ? 'Returned'
        : days < 0
          ? `${-days} day${days === -1 ? '' : 's'} overdue`
          : days === 0
            ? 'Due today'
            : `Due in ${days} day${days === 1 ? '' : 's'}`}
    </span>
  )
}