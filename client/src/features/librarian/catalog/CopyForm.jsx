import { useState } from 'react'

export default function CopyForm({ copy, busy, onSave, onDelete }) {
  const [location, setLocation] = useState(copy?.shelf_location || '')
  const [condition, setCondition] = useState(copy?.copy_condition || 'GOOD')
  const [confirm, setConfirm] = useState(false)
  const id = copy?.copy_id || 'new'
  return (
    <form
      className="copy-form"
      onSubmit={(event) => {
        event.preventDefault()
        onSave({ shelf_location: location.trim(), copy_condition: condition })
      }}
    >
      {copy && (
        <div>
          <strong>Copy #{copy.copy_id}</strong>
          <span className={`badge ${copy.available ? 'active' : 'soon'}`}>
            {copy.available
              ? 'Available'
              : copy.copy_condition === 'REPAIR'
                ? 'In repair'
                : 'On loan'}
          </span>
        </div>
      )}
      <label htmlFor={`copy-location-${id}`}>Shelf location</label>
      <input
        id={`copy-location-${id}`}
        value={location}
        onChange={(event) => setLocation(event.target.value)}
        maxLength={30}
        required
        pattern=".*\S.*"
        disabled={busy}
      />
      <label htmlFor={`copy-condition-${id}`}>Condition</label>
      <select
        id={`copy-condition-${id}`}
        value={condition}
        onChange={(event) => setCondition(event.target.value)}
        disabled={busy}
      >
        <option value="GOOD">Good</option>
        <option value="FAIR">Fair</option>
        <option value="REPAIR">In repair</option>
      </select>
      <div className="inventory-actions">
        <button className="button primary" disabled={busy}>
          {copy ? 'Save copy' : 'Add copy'}
        </button>
        {copy && (
          <button
            type="button"
            className="button secondary"
            disabled={busy || Boolean(copy.has_loans)}
            onClick={() => setConfirm(true)}
          >
            Remove copy
          </button>
        )}
      </div>
      {copy?.has_loans ? (
        <p className="muted">This copy has borrowing history and must be retained.</p>
      ) : null}
      {confirm && (
        <div className="inventory-confirm">
          <p>Remove copy #{copy.copy_id} from the library?</p>
          <div className="inventory-actions">
            <button type="button" className="button danger" disabled={busy} onClick={onDelete}>
              Confirm removal
            </button>
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </form>
  )
}
