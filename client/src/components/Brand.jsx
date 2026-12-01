export function Mark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path
          d="M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2V4ZM12 6v15"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

export default function Brand() {
  return (
    <div className="brand">
      <Mark />
      <span>
        Chapter
        <span className="brand-sub">LIBRARY MANAGEMENT</span>
      </span>
    </div>
  )
}