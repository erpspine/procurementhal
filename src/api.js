// Dev: Vite proxies /procurement/api to Apache (see vite.config.js).
// Build: the app is served from <folder>/dist/, so the API is one level up.
const BASE = import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? '/procurement/api' : '../api')

async function request(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${BASE}/${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.')
  }
  let data = null
  try {
    data = await res.json()
  } catch {
    // non-JSON response
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Server error (${res.status}). Please try again.`)
    err.status = res.status
    err.fields = data?.errors
    throw err
  }
  return data
}

const qs = (filters = {}) =>
  new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString()

export const api = {
  submit: (payload) => request('submit.php', { method: 'POST', body: payload }),
  login: (email, password) => request('login.php', { method: 'POST', body: { email, password } }),
  logout: () => request('logout.php', { method: 'POST' }),
  me: () => request('me.php'),
  requests: (filters) => request(`requests.php?${qs(filters)}`),
  exportUrl: (filters) => `${BASE}/export.php?${qs(filters)}`,
}
