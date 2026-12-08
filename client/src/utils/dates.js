// Date helpers shared by reader and librarian dashboards.
const day = 86400000
export function daysFromToday(offset) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
export function daysUntil(value) {
  return Math.round(
    (new Date(`${value}T12:00:00`) - new Date(`${daysFromToday(0)}T12:00:00`)) / day,
  )
}
export function formatDate(value) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
