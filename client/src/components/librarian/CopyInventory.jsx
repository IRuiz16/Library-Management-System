import { useEffect, useRef, useState } from 'react'
import { createCopy, deleteCopy, getBookCopies, updateCopy } from '../../api'

function CopyForm({ copy, busy, onSave, onDelete }) {
  const [location, setLocation] = useState(copy?.shelf_location || '')
  const [condition, setCondition] = useState(copy?.copy_condition || 'GOOD')
  const [confirm, setConfirm] = useState(false)
  const id = copy?.copy_id || 'new'
  return <form className="copy-form" onSubmit={event => { event.preventDefault(); onSave({ shelf_location: location.trim(), copy_condition: condition }) }}>
    {copy && <div><strong>Copy #{copy.copy_id}</strong><span className={`badge ${copy.available ? 'active' : 'soon'}`}>{copy.available ? 'Available' : copy.copy_condition === 'REPAIR' ? 'In repair' : 'On loan'}</span></div>}
    <label htmlFor={`copy-location-${id}`}>Shelf location</label><input id={`copy-location-${id}`} value={location} onChange={event => setLocation(event.target.value)} maxLength={30} required pattern=".*\S.*" disabled={busy} />
    <label htmlFor={`copy-condition-${id}`}>Condition</label><select id={`copy-condition-${id}`} value={condition} onChange={event => setCondition(event.target.value)} disabled={busy}><option value="GOOD">Good</option><option value="FAIR">Fair</option><option value="REPAIR">In repair</option></select>
    <div className="inventory-actions"><button className="button primary" disabled={busy}>{copy ? 'Save copy' : 'Add copy'}</button>
      {copy && <button type="button" className="button secondary" disabled={busy || Boolean(copy.has_loans)} onClick={() => setConfirm(true)}>Remove copy</button>}
    </div>
    {copy?.has_loans ? <p className="muted">This copy has borrowing history and must be retained.</p> : null}
    {confirm && <div className="inventory-confirm"><p>Remove copy #{copy.copy_id} from the library?</p><div className="inventory-actions"><button type="button" className="button danger" disabled={busy} onClick={onDelete}>Confirm removal</button><button type="button" className="text-button" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button></div></div>}
  </form>
}

export default function CopyInventory({ ISBN, onChanged, onBusy }) {
  const [copies, setCopies] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const submitting = useRef(false)
  const mutation = useRef(null)
  useEffect(() => () => mutation.current?.abort(), [])
  useEffect(() => {
    const controller = new AbortController()
    getBookCopies(ISBN, controller.signal).then(result => { if (!controller.signal.aborted) setCopies(result) })
      .catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [ISBN, revision])
  async function save(action) {
    if (submitting.current) return
    submitting.current = true
    setBusy(true); onBusy(true); setError('')
    const controller = new AbortController()
    mutation.current = controller
    try {
      await action(controller.signal)
      const updated = await getBookCopies(ISBN, controller.signal)
      if (!controller.signal.aborted) { setCopies(updated); setRevision(value => value + 1); onChanged('Inventory saved.') }
    } catch (err) {
      if (!controller.signal.aborted) setError(err.name === 'TimeoutError' ? 'The request timed out. Reload copies before trying again.' : err.message)
    } finally {
      submitting.current = false
      if (!controller.signal.aborted) { setBusy(false); onBusy(false) }
    }
  }
  return <div>
    {error && <p role="alert" className="error-message">{error} <button type="button" className="text-button" disabled={busy} onClick={() => { setError(''); setRevision(value => value + 1) }}>Reload copies</button></p>}
    {copies === null ? <p role="status">Loading copies...</p> : <>
      <p className="muted">{copies.length} physical {copies.length === 1 ? 'copy' : 'copies'}. Copies with borrowing history cannot be removed.</p>
      {copies.map(copy => <CopyForm key={`${copy.copy_id}-${copy.shelf_location}-${copy.copy_condition}`} copy={copy} busy={busy} onSave={changes => save(signal => updateCopy(ISBN, copy.copy_id, changes, signal))} onDelete={() => save(signal => deleteCopy(ISBN, copy.copy_id, signal))} />)}
      <h3>Add a physical copy</h3><CopyForm key={`new-${revision}`} busy={busy} onSave={data => save(signal => createCopy(ISBN, data, signal))} />
    </>}
  </div>
}
