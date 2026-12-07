// A labelled <select> with an optional error message, matching FormField.
export function SelectField({ label, name, error, children, ...selectProps }) {
  const errorId = error ? `${name}-error` : undefined
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <select
        id={name}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={errorId}
        {...selectProps}
      >
        {children}
      </select>
      {error && (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  )
}
