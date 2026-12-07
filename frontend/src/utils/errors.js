// Turn an Axios error from the DRF API into messages a form can show.
//
// DRF returns either {"detail": "..."} or field errors such as
// {"email": ["A user with this email already exists."]}.
// Returns { form: string|null, fields: { fieldName: "message" } }.
export function parseApiError(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data

  if (!error?.response) {
    return { form: 'Cannot reach the server. Check your connection and try again.', fields: {} }
  }
  if (!data || typeof data !== 'object') {
    return { form: fallback, fields: {} }
  }

  const fields = {}
  let form = null
  for (const [key, value] of Object.entries(data)) {
    const message = Array.isArray(value) ? value.join(' ') : String(value)
    if (key === 'detail' || key === 'non_field_errors') {
      form = message
    } else {
      fields[key] = message
    }
  }
  return { form, fields }
}
