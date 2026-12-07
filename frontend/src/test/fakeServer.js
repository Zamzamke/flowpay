import axios from 'axios'

import { api } from '../api/client'

// A tiny in-test replacement for the Django API. Both the shared `api`
// instance and the bare axios used for token refresh go through it.
//
// `routes` maps "METHOD /path/" to a handler (config) => [status, data].
// A handler may return a promise, e.g. to simulate a slow response.
export function installFakeServer(routes) {
  const calls = []
  const adapter = async (config) => {
    const path = config.url.replace(/^\/api/, '')
    const key = `${config.method.toUpperCase()} ${path}`
    calls.push({
      key,
      headers: config.headers,
      params: config.params ?? {},
      data: config.data ? JSON.parse(config.data) : null,
    })
    const handler = routes[key]
    const [status, data] = handler ? await handler(config) : [404, { detail: 'Not found.' }]
    const response = { status, data, headers: {}, config, statusText: String(status) }
    if (status >= 400) {
      throw new axios.AxiosError(`Request failed with status code ${status}`, String(status), config, null, response)
    }
    return response
  }
  api.defaults.adapter = adapter
  axios.defaults.adapter = adapter
  return calls
}
