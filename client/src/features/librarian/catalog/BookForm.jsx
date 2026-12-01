import { useState } from 'react'

export default function BookForm({ book, options, busy, onSave }) {
  const [values, setValues] = useState(() => ({
    ISBN: book?.ISBN || '',
    title: book?.title || '',
    auth_id: String(book?.auth_id || ''),
    genre: book?.genre || '',
    summary: book?.summary || '',
    publisher_id: String(book?.publisher_id || ''),
    publication_year: String(book?.publication_year || ''),
    shelf_location: 'New arrivals',
  }))
  const change = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }))
  function submit(event) {
    event.preventDefault()
    const payload = {
      ...values,
      title: values.title.trim(),
      genre: values.genre.trim(),
      auth_id: Number(values.auth_id),
      publisher_id: Number(values.publisher_id),
      publication_year: Number(values.publication_year),
      summary: values.summary || null,
    }
    if (book) {
      delete payload.ISBN
      delete payload.shelf_location
    } else payload.shelf_location = values.shelf_location.trim()
    onSave(payload)
  }
  return (
    <form className="inventory-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <label htmlFor="book-isbn">ISBN</label>
        <input
          id="book-isbn"
          name="ISBN"
          value={values.ISBN}
          onChange={change}
          required
          pattern="[0-9]{13}"
          minLength={13}
          maxLength={13}
          readOnly={Boolean(book)}
        />
        <label htmlFor="book-title">Title</label>
        <input
          id="book-title"
          name="title"
          value={values.title}
          onChange={change}
          required
          maxLength={150}
          pattern=".*\S.*"
        />
        <label htmlFor="book-author">Author</label>
        <select id="book-author" name="auth_id" value={values.auth_id} onChange={change} required>
          <option value="">Select an author</option>
          {options.authors.map((author) => (
            <option key={author.auth_id} value={author.auth_id}>
              {author.name}
            </option>
          ))}
        </select>
        <label htmlFor="book-genre">Genre</label>
        <input
          id="book-genre"
          name="genre"
          value={values.genre}
          onChange={change}
          required
          maxLength={45}
          pattern=".*\S.*"
        />
        <label htmlFor="book-publisher">Publisher</label>
        <select
          id="book-publisher"
          name="publisher_id"
          value={values.publisher_id}
          onChange={change}
          required
        >
          <option value="">Select a publisher</option>
          {options.publishers.map((publisher) => (
            <option key={publisher.publisher_id} value={publisher.publisher_id}>
              {publisher.name}
            </option>
          ))}
        </select>
        <label htmlFor="book-year">Publication year</label>
        <input
          id="book-year"
          name="publication_year"
          type="number"
          min={1}
          max={32767}
          step={1}
          required
          value={values.publication_year}
          onChange={change}
        />
        {!book && (
          <>
            <label htmlFor="book-shelf">First copy shelf location</label>
            <input
              id="book-shelf"
              name="shelf_location"
              value={values.shelf_location}
              onChange={change}
              required
              maxLength={30}
              pattern=".*\S.*"
            />
            <p className="muted">Adding a book includes one available copy in good condition.</p>
          </>
        )}
        <label htmlFor="book-summary">Summary (optional)</label>
        <textarea
          id="book-summary"
          name="summary"
          maxLength={500}
          rows={4}
          value={values.summary}
          onChange={change}
        />
        <button
          className="button primary"
          disabled={!options.authors.length || !options.publishers.length}
        >
          {busy ? 'Saving...' : book ? 'Save book' : 'Add book'}
        </button>
      </fieldset>
      {(!options.authors.length || !options.publishers.length) && (
        <p role="status">An author and publisher must be available before adding a book.</p>
      )}
    </form>
  )
}
