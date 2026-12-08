export default function LibrarianMembers({ query, setQuery, filteredReaders }) {
  return (
    <section className="history-panel">
      <div className="history-tools">
        <label className="search-label" style={{ width: '100%' }}>
          Search members
          <input
            type="search"
            placeholder="Reader name or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <p className="result-count" aria-live="polite">
        {filteredReaders.length} {filteredReaders.length === 1 ? 'member' : 'members'} found
      </p>

      <div className="table-scroll">
        <table>
          <caption className="sr-only">Registered library members</caption>
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col">Email</th>
              <th scope="col">Reader ID</th>
              <th scope="col">Active Loans</th>
            </tr>
          </thead>
          <tbody>
            {filteredReaders.map((reader) => (
              <tr key={reader.reader_id}>
                <td>
                  <strong>{reader.name}</strong>
                </td>
                <td>{reader.email}</td>
                <td>#{reader.reader_id}</td>
                <td>{reader.activeLoans} active</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!filteredReaders.length && <p className="empty-state">No members match your search.</p>}
    </section>
  )
}
