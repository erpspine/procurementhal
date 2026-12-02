import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api.js'
import logo from './assets/hal-logo.png'

const money = (n) => Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api.login(email.trim(), password)
      onLogin(res.email)
    } catch (err) {
      setError(err.message)
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page login-page">
      <header className="page-header">
        <img src={logo} alt="HAL – Hanspaul Group" className="brand-logo" width="120" height="47" />
        <h1>Procurement Admin</h1>
        <p>Restricted access. Sign in to view and download submitted requests.</p>
      </header>
      <form className="card login-card" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  )
}

function Dashboard({ email, onLogout }) {
  const [filters, setFilters] = useState({ from: '', to: '', department: '' })
  const [data, setData] = useState({ rows: [], departments: [] })
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    api
      .requests(filters)
      .then((res) => {
        if (cancelled) return
        setData(res)
        setStatus('ready')
      })
      .catch((err) => {
        if (cancelled) return
        if (err.status === 401) return onLogout()
        setError(err.message)
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [filters, reloadKey, onLogout])

  const setFilter = (key) => (e) => {
    setStatus('loading')
    setFilters((f) => ({ ...f, [key]: e.target.value }))
  }
  const refresh = () => {
    setStatus('loading')
    setReloadKey((k) => k + 1)
  }
  const clearFilters = () => {
    setStatus('loading')
    setFilters({ from: '', to: '', department: '' })
  }

  const logout = async () => {
    try {
      await api.logout()
    } finally {
      onLogout()
    }
  }

  const { rows } = data
  const stats = useMemo(() => {
    const totals = {}
    rows.forEach((r) => {
      totals[r.currency] = (totals[r.currency] || 0) + (r.total ?? 0)
    })
    return {
      requests: new Set(rows.map((r) => r.ref)).size,
      items: rows.length,
      unpriced: rows.filter((r) => r.total === null).length,
      totals,
    }
  }, [rows])

  const hasFilters = filters.from || filters.to || filters.department

  return (
    <div className="page page-wide">
      <header className="page-header admin-header">
        <div>
          <img src={logo} alt="HAL – Hanspaul Group" className="brand-logo" width="120" height="47" />
          <h1>Procurement Requests</h1>
          <p>Signed in as {email}</p>
        </div>
        <button type="button" className="btn secondary" onClick={logout}>Sign out</button>
      </header>

      <section className="card">
        <div className="filters">
          <label className="field">
            <span className="field-label">Submitted from</span>
            <input type="date" value={filters.from} onChange={setFilter('from')} />
          </label>
          <label className="field">
            <span className="field-label">Submitted to</span>
            <input type="date" value={filters.to} onChange={setFilter('to')} />
          </label>
          <label className="field">
            <span className="field-label">Department</span>
            <select value={filters.department} onChange={setFilter('department')}>
              <option value="">All departments</option>
              {data.departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <div className="filter-actions">
            {hasFilters && (
              <button type="button" className="btn secondary" onClick={clearFilters}>Clear filters</button>
            )}
            <button type="button" className="btn secondary" onClick={refresh}>Refresh</button>
            <a className={`btn ${rows.length ? '' : 'disabled'}`} href={api.exportUrl(filters)} aria-disabled={!rows.length}>
              Download Excel
            </a>
          </div>
        </div>
      </section>

      <div className="stats">
        <div className="stat"><span>Requests</span><strong>{stats.requests}</strong></div>
        <div className="stat"><span>Line items</span><strong>{stats.items}</strong></div>
        {stats.unpriced > 0 && (
          <div className="stat"><span>Not priced</span><strong>{stats.unpriced}</strong></div>
        )}
        {Object.entries(stats.totals).map(([cur, t]) => (
          <div className="stat" key={cur}><span>Total ({cur})</span><strong>{money(t)}</strong></div>
        ))}
      </div>

      <section className="card">
        {status === 'loading' && <p className="muted">Loading…</p>}
        {status === 'error' && <div className="error-banner" role="alert">{error}</div>}
        {status === 'ready' && rows.length === 0 && (
          <p className="muted">{hasFilters ? 'No requests match these filters.' : 'No requests have been submitted yet.'}</p>
        )}
        {status === 'ready' && rows.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ref</th><th>Submitted</th><th>Department</th><th>HOD</th><th>Details</th>
                  <th>Specification / Scope</th><th>UOM</th><th>Qty</th><th>Needed</th><th>Renewal</th>
                  <th>Cur.</th><th>Unit Cost</th><th>VAT</th><th>Est. Total</th><th>Priority</th><th>Reason / Project</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.ref}-${r.line_no}`}>
                    <td data-label="Ref" className="row-title nowrap"><span>{r.ref} <span className="muted">#{r.line_no}</span></span></td>
                    <td data-label="Submitted" className="nowrap">{r.submitted_at}</td>
                    <td data-label="Department">{r.department}</td>
                    <td data-label="HOD">{r.hod_name}</td>
                    <td data-label="Details">{r.details}</td>
                    <td data-label="Specification / Scope">{r.specification || '—'}</td>
                    <td data-label="UOM">{r.uom || '—'}</td>
                    <td data-label="Qty" className="num">{r.qty ?? '—'}</td>
                    <td data-label="Needed">{r.needed_month}</td>
                    <td data-label="Renewal">{r.renewal_date || '—'}</td>
                    <td data-label="Currency">{r.currency}</td>
                    <td data-label="Unit Cost" className="num">{r.unit_cost === null ? 'Not priced' : money(r.unit_cost)}</td>
                    <td data-label="VAT" className="num"><span>{r.vat_amount === null ? '—' : `${money(r.vat_amount)} (${r.vat_pct}%)`}</span></td>
                    <td data-label="Est. Total" className="num"><strong>{r.total === null ? '—' : money(r.total)}</strong></td>
                    <td data-label="Priority"><span className={`badge ${r.priority.toLowerCase()}`}>{r.priority}</span></td>
                    <td data-label="Reason / Project">{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default function Admin() {
  const [user, setUser] = useState(undefined) // undefined = checking, null = signed out
  const signOut = useCallback(() => setUser(null), [])

  useEffect(() => {
    api
      .me()
      .then((r) => setUser(r.email))
      .catch(() => setUser(null))
  }, [])

  if (user === undefined) return <div className="page"><p className="muted">Loading…</p></div>
  return user ? <Dashboard email={user} onLogout={signOut} /> : <Login onLogin={setUser} />
}
