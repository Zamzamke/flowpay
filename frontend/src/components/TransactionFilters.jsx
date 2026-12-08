// Filter controls for the transactions list. `filters` holds the current
// values (from the URL); onChange(name, value) updates one of them.
export function TransactionFilters({ filters, categories, onChange, onClear }) {
  const shown = filters.type ? categories.filter((c) => c.type === filters.type) : categories
  const active = Object.values(filters).some(Boolean)

  function handle(event) {
    onChange(event.target.name, event.target.value)
  }

  return (
    <div className="filters" role="search" aria-label="Filter transactions">
      <label>
        Type
        <select name="type" value={filters.type} onChange={handle}>
          <option value="">All</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </select>
      </label>
      <label>
        Category
        <select name="category" value={filters.category} onChange={handle}>
          <option value="">All</option>
          {shown.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        From
        <input type="date" name="date_from" value={filters.date_from} max={filters.date_to || undefined} onChange={handle} />
      </label>
      <label>
        To
        <input type="date" name="date_to" value={filters.date_to} min={filters.date_from || undefined} onChange={handle} />
      </label>
      {active && (
        <button type="button" className="button-link" onClick={onClear}>
          Clear filters
        </button>
      )}
    </div>
  )
}
