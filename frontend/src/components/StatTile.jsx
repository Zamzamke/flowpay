// One headline figure: a label, the value, and an optional note underneath.
export function StatTile({ label, value, note }) {
  return (
    <div className="card stat-tile">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {note && <p className="stat-note">{note}</p>}
    </div>
  )
}
