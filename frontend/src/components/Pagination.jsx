// Previous / next controls for a DRF page ({ count, next, previous }).
export function Pagination({ page, hasPrevious, hasNext, onPageChange }) {
  if (!hasPrevious && !hasNext) return null
  return (
    <nav className="pagination" aria-label="Pages">
      <button type="button" className="button-secondary" disabled={!hasPrevious} onClick={() => onPageChange(page - 1)}>
        Previous
      </button>
      <span>Page {page}</span>
      <button type="button" className="button-secondary" disabled={!hasNext} onClick={() => onPageChange(page + 1)}>
        Next
      </button>
    </nav>
  )
}
