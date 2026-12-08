import { useEffect, useRef } from 'react'

export default function InventoryDialog({ title, busy, onClose, children }) {
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="inventory-dialog"
      aria-labelledby="inventory-dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <div className="inventory-dialog-heading">
        <h2 id="inventory-dialog-title">{title}</h2>
        <button type="button" className="text-button" disabled={busy} onClick={onClose}>
          Close
        </button>
      </div>
      {children}
    </dialog>
  )
}
