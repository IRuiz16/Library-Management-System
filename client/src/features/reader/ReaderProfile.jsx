export default function ReaderProfile({ reader }) {
  return (
    <section className="profile-panel">
      <div className="profile-intro">
        <span className="avatar large">{reader.name[0]}</span>
        <h2>{reader.name}</h2>
        <p className="muted">Library reader #{reader.reader_id}</p>
      </div>
      <dl>
        {[
          ['Full name', reader.name],
          ['Email address', reader.email],
          ['Phone number', reader.phone_no],
          ['Address', reader.address],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || 'Not provided'}</dd>
          </div>
        ))}
      </dl>
      <p className="profile-help">
        Need to update your details? Ask your librarian to update your member record.
      </p>
    </section>
  )
}
