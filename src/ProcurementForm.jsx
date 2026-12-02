import { useMemo, useRef, useState } from 'react'
import Swal from 'sweetalert2'
import DepartmentSelect from './DepartmentSelect.jsx'
import { api } from './api.js'
import logo from './assets/hal-logo.png'

const BRAND_RED = '#e9252c'
const OTHER_DEPT = 'Others'
const DEPARTMENTS = [
  'Sales & Marketing',
  'Finance & Accounts',
  'IT & Graphics',
  'Admin',
  'Procurement',
  'Production',
  'RND/CNC',
  'Electrical',
  'Quality',
  'Maintenance',
  'HR',
  'Logistics',
  'Fire & Safety',
  'After Sales',
  OTHER_DEPT,
]
const departmentName = (h) => (h.department === OTHER_DEPT ? h.departmentOther.trim() : h.department)
const UOMS = ['Pcs', 'Box', 'Set', 'Kg', 'Litre', 'Metre', 'Pair', 'Lot', 'Month', 'Year', 'Service', 'License']
const CURRENCIES = ['TZS', 'USD', 'EUR', 'KES', 'GBP']
const PRIORITIES = ['High', 'Medium', 'Low']

let nextId = 1
const newItem = (overrides = {}) => ({
  id: nextId++,
  details: '',
  specification: '',
  uom: '',
  qty: '',
  neededMonth: '',
  renewalDate: '',
  currency: 'TZS',
  estCost: '',
  vat: '18',
  priority: 'Medium',
  reason: '',
  ...overrides,
})

// Accept "450,000" / "450 000" as well as "450000"
const clean = (v) => String(v ?? '').replace(/[,\s]/g, '')
const isNum = (v) => clean(v) !== '' && Number.isFinite(Number(clean(v)))
const num = (v) => (isNum(v) ? Number(clean(v)) : 0)
// Show "450000" as "450,000" (keeps any decimals as typed)
const groupDigits = (v) => {
  const c = clean(v)
  if (!isNum(c)) return v
  const [int, dec] = c.split('.')
  return Number(int).toLocaleString('en-US') + (dec !== undefined ? `.${dec}` : '')
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Est. cost is optional: an item without a price is "not priced" and left out of totals.
// A blank Qty counts as 1 (same rule as the server).
function calcItem(item) {
  const priced = isNum(item.estCost)
  const qtyBlank = clean(item.qty) === ''
  const qty = qtyBlank ? 1 : num(item.qty)
  const subtotal = priced ? qty * num(item.estCost) : 0
  const vatAmount = (subtotal * num(item.vat)) / 100
  return { priced, qtyBlank, subtotal, vatAmount, total: subtotal + vatAmount }
}

const fmt = (n, currency) =>
  `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const NOT_PRICED = 'Not priced'

const REQUIRED = ['details', 'neededMonth', 'currency', 'priority', 'reason']

function validate(header, items) {
  const errors = {}
  if (!header.department) errors.department = 'Department is required'
  else if (header.department === OTHER_DEPT && !header.departmentOther.trim())
    errors.departmentOther = 'Please specify the department'
  if (!header.hodName.trim()) errors.hodName = 'Name is required'
  items.forEach((item) => {
    REQUIRED.forEach((field) => {
      if (!String(item[field]).trim()) errors[`${item.id}.${field}`] = 'Required'
    })
    const numeric = (field, check, msg) => {
      if (!clean(item[field])) return
      if (!isNum(item[field])) errors[`${item.id}.${field}`] = 'Enter a number'
      else if (!check(num(item[field]))) errors[`${item.id}.${field}`] = msg
    }
    numeric('qty', (n) => n > 0, 'Must be > 0')
    numeric('estCost', (n) => n >= 0, 'Cannot be negative')
    numeric('vat', (n) => n >= 0 && n <= 100, '0–100')
  })
  return errors
}

function totalsByCurrency(items) {
  const totals = {}
  items.forEach((item) => {
    const { priced, subtotal, vatAmount, total } = calcItem(item)
    const t = (totals[item.currency] ??= { subtotal: 0, vat: 0, total: 0, priced: 0, unpriced: 0 })
    if (!priced) {
      t.unpriced++
      return
    }
    t.priced++
    t.subtotal += subtotal
    t.vat += vatAmount
    t.total += total
  })
  return totals
}

function Field({ label, error, required, className = '', as: Tag = 'label', children }) {
  return (
    <Tag className={`field ${error ? 'has-error' : ''} ${className}`}>
      <span className="field-label">
        {label}
        {required && <span className="req">*</span>}
      </span>
      {children}
      {error && <span className="field-error">{error}</span>}
    </Tag>
  )
}

function ItemCard({ item, index, errors, canRemove, collapsed, onToggle, onChange, onRemove, onDuplicate }) {
  const e = (f) => errors[`${item.id}.${f}`]
  const set = (field) => (ev) => onChange(item.id, field, ev.target.value)
  const { priced, qtyBlank, vatAmount, total } = calcItem(item)
  const hasErrors = Object.keys(errors).some((k) => k.startsWith(`${item.id}.`))

  return (
    <fieldset className={`item-card ${collapsed ? 'collapsed' : ''} ${hasErrors ? 'card-error' : ''}`}>
      <legend className="sr-only">Item {index + 1}</legend>
      <div className="item-head">
        <button type="button" className="item-toggle" onClick={() => onToggle(item.id)} aria-expanded={!collapsed}>
          <span className="chevron" aria-hidden="true">▾</span>
          <span className="item-title">Item {index + 1}</span>
          {collapsed && (
            <span className="item-summary">
              {item.details || 'Untitled'} · {priced ? fmt(total, item.currency) : NOT_PRICED}
            </span>
          )}
        </button>
        <div className="item-actions">
          <button type="button" className="btn-link" onClick={() => onDuplicate(item.id)}>
            Duplicate
          </button>
          {canRemove && (
            <button type="button" className="btn-link danger" onClick={() => onRemove(item.id)}>
              Remove
            </button>
          )}
        </div>
      </div>

      {!collapsed && <div className="grid">
        <Field label="Details (Item / Service)" required error={e('details')} className="span-2">
          <input value={item.details} onChange={set('details')} placeholder="e.g. Laptop, Cleaning service" />
        </Field>
        <Field label="Priority" required error={e('priority')}>
          <select value={item.priority} onChange={set('priority')} data-priority={item.priority}>
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>

        <Field label="Specification or Scope" error={e('specification')} className="span-3">
          <textarea rows={2} value={item.specification} onChange={set('specification')} placeholder="Technical specification or scope of work" />
        </Field>

        <Field label="UOM" error={e('uom')}>
          <input list="uom-list" value={item.uom} onChange={set('uom')} placeholder="Pcs" />
        </Field>
        <Field label="Qty" error={e('qty')}>
          <input type="text" inputMode="decimal" value={item.qty} onChange={set('qty')} placeholder="1" />
        </Field>
        <Field label="Needed Month" required error={e('neededMonth')}>
          <input type="month" value={item.neededMonth} onChange={set('neededMonth')} />
        </Field>

        <Field label="Renewal Date" error={e('renewalDate')}>
          <input type="date" value={item.renewalDate} onChange={set('renewalDate')} />
        </Field>
        <Field label="Currency" required error={e('currency')}>
          <select value={item.currency} onChange={set('currency')}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Est. Unit Cost" error={e('estCost')}>
          <input
            type="text"
            inputMode="decimal"
            value={item.estCost}
            onChange={set('estCost')}
            onBlur={() => onChange(item.id, 'estCost', groupDigits(item.estCost))}
            placeholder="Leave blank if unknown"
          />
        </Field>

        <Field label="VAT (%)" error={e('vat')}>
          <input type="text" inputMode="decimal" value={item.vat} onChange={set('vat')} placeholder="0" />
        </Field>
        <div className="field computed">
          <span className="field-label">VAT Amount</span>
          <output className={priced ? '' : 'not-priced'}>{priced ? fmt(vatAmount, item.currency) : '—'}</output>
        </div>
        <div className="field computed total span-sm-full">
          <span className="field-label">Est. Total{priced && qtyBlank ? ' (Qty 1)' : ''}</span>
          <output className={priced ? '' : 'not-priced'}>{priced ? fmt(total, item.currency) : NOT_PRICED}</output>
        </div>

        <Field label="Reason / Project" required error={e('reason')} className="span-3">
          <textarea rows={2} value={item.reason} onChange={set('reason')} placeholder="Why is this needed? Which project?" />
        </Field>
      </div>}
    </fieldset>
  )
}

function TotalsSummary({ items }) {
  const totals = useMemo(() => totalsByCurrency(items), [items])
  return (
    <div className="totals">
      {Object.entries(totals).map(([cur, t]) => (
        <div key={cur} className="totals-row">
          {t.priced > 0 ? (
            <>
              <span>Subtotal {fmt(t.subtotal, cur)}</span>
              <span>VAT {fmt(t.vat, cur)}</span>
              <strong>Total {fmt(t.total, cur)}</strong>
            </>
          ) : (
            <strong>{cur}: {NOT_PRICED}</strong>
          )}
          {t.unpriced > 0 && t.priced > 0 && (
            <span className="muted">+ {t.unpriced} item{t.unpriced > 1 ? 's' : ''} not priced</span>
          )}
        </div>
      ))}
    </div>
  )
}

function Review({ request, onNew }) {
  const { header, items, submittedAt, ref } = request
  return (
    <div className="review">
      <div className="review-banner no-print">
        Request <strong>{ref}</strong> was submitted successfully on {submittedAt}.
      </div>
      <div className="review-meta">
        <div><span>Reference</span><strong>{ref}</strong></div>
        <div><span>Department</span><strong>{departmentName(header)}</strong></div>
        <div><span>Head of Department</span><strong>{header.hodName}</strong></div>
        <div><span>Request Date</span><strong>{header.requestDate}</strong></div>
        <div><span>Items</span><strong>{items.length}</strong></div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th><th>Details</th><th>Specification / Scope</th><th>UOM</th><th>Qty</th>
              <th>Needed</th><th>Renewal</th><th>Cur.</th><th>Est. Cost</th><th>VAT</th>
              <th>Est. Total</th><th>Priority</th><th>Reason / Project</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const { priced, vatAmount, total } = calcItem(it)
              return (
                <tr key={it.id}>
                  <td data-label="#" className="row-no">{i + 1}</td>
                  <td data-label="Details" className="row-title">{it.details}</td>
                  <td data-label="Specification / Scope">{it.specification || '—'}</td>
                  <td data-label="UOM">{it.uom || '—'}</td>
                  <td data-label="Qty" className="num">{it.qty || '—'}</td>
                  <td data-label="Needed">{it.neededMonth}</td>
                  <td data-label="Renewal">{it.renewalDate || '—'}</td>
                  <td data-label="Currency">{it.currency}</td>
                  <td data-label="Est. Unit Cost" className="num">{priced ? num(it.estCost).toLocaleString() : NOT_PRICED}</td>
                  <td data-label="VAT" className="num">{priced ? `${vatAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })} (${it.vat || 0}%)` : '—'}</td>
                  <td data-label="Est. Total" className="num"><strong>{priced ? total.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—'}</strong></td>
                  <td data-label="Priority"><span className={`badge ${it.priority.toLowerCase()}`}>{it.priority}</span></td>
                  <td data-label="Reason / Project">{it.reason}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <TotalsSummary items={items} />
      <div className="signatures">
        <div>Prepared by (HOD): {header.hodName}<span className="sig-line" /></div>
        <div>Approved by:<span className="sig-line" /></div>
      </div>
      <div className="form-actions no-print">
        <button type="button" className="btn secondary" onClick={() => window.print()}>Print</button>
        <button type="button" className="btn" onClick={onNew}>New Request</button>
      </div>
    </div>
  )
}

const today = () => new Date().toISOString().slice(0, 10)
const emptyHeader = () => ({ department: '', departmentOther: '', hodName: '', requestDate: today() })

export default function ProcurementForm() {
  const [header, setHeader] = useState(emptyHeader)
  const [items, setItems] = useState(() => [newItem()])
  const [errors, setErrors] = useState({})
  const [submitted, setSubmitted] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const [serverError, setServerError] = useState('')
  const [collapsed, setCollapsed] = useState(() => new Set())

  const clearError = (key) =>
    setErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })

  const setHeaderField = (field) => (ev) => {
    setHeader((h) => ({ ...h, [field]: ev.target.value }))
    clearError(field)
  }

  const updateItem = (id, field, value) => {
    setItems((list) => list.map((it) => (it.id === id ? { ...it, [field]: value } : it)))
    clearError(`${id}.${field}`)
  }
  // Collapse finished items so long requests stay manageable on a phone
  const toggleItem = (id) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const focusItem = (id) =>
    requestAnimationFrame(() => document.getElementById(`item-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

  const addItem = () => {
    const last = items[items.length - 1]
    // carry over currency/VAT/month from the previous line to save typing
    const item = newItem({ currency: last.currency, vat: last.vat, neededMonth: last.neededMonth })
    setItems((list) => [...list, item])
    setCollapsed(new Set(items.map((it) => it.id)))
    focusItem(item.id)
  }
  const removeItem = (id) => setItems((list) => list.filter((it) => it.id !== id))
  const duplicateItem = (id) => {
    const idx = items.findIndex((it) => it.id === id)
    const copy = { ...items[idx], id: nextId++ }
    setItems([...items.slice(0, idx + 1), copy, ...items.slice(idx + 1)])
    setCollapsed(new Set(items.map((it) => it.id)))
    focusItem(copy.id)
  }

  const showErrors = (errs) => {
    setErrors(errs)
    // expand any collapsed item that has errors so the fields are visible
    setCollapsed((prev) => new Set([...prev].filter((id) => !Object.keys(errs).some((k) => k.startsWith(`${id}.`)))))
    requestAnimationFrame(() => document.querySelector('.has-error input, .has-error select, .has-error textarea')?.focus())
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    // ref guard blocks a double tap even before React re-renders the disabled button
    if (submittingRef.current) return
    setServerError('')
    const errs = validate(header, items)
    if (Object.keys(errs).length) return showErrors(errs)
    setErrors({})

    submittingRef.current = true
    setSubmitting(true)
    // blocking loader: no clicks, Esc or outside taps until the server answers
    Swal.fire({
      title: 'Submitting request…',
      text: 'Please wait and do not close this page.',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => Swal.showLoading(),
    })
    try {
      const res = await api.submit({
        department: departmentName(header),
        hodName: header.hodName,
        requestDate: header.requestDate,
        items: items.map(({ id: _id, ...rest }) => ({
          ...rest,
          qty: clean(rest.qty),
          estCost: clean(rest.estCost),
          vat: clean(rest.vat),
        })),
      })
      setSubmitted({ header, items, ref: res.ref, submittedAt: res.submittedAt })
      window.scrollTo({ top: 0 })
      Swal.fire({
        icon: 'success',
        title: 'Request submitted!',
        html: `Your reference number is<br><b class="swal-ref">${esc(res.ref)}</b><br>Please keep it for follow-up.`,
        confirmButtonText: 'OK',
        confirmButtonColor: BRAND_RED,
      })
    } catch (err) {
      setServerError(err.message)
      const failed = Swal.fire({
        icon: 'error',
        title: 'Submission failed',
        text: err.message,
        confirmButtonText: 'OK',
        confirmButtonColor: BRAND_RED,
      })
      if (err.fields) {
        // map server keys like "items.0.qty" to the form's "<itemId>.qty"
        const mapped = {}
        Object.entries(err.fields).forEach(([key, msg]) => {
          const m = key.match(/^items\.(\d+)\.(\w+)$/)
          if (m && items[+m[1]]) mapped[`${items[+m[1]].id}.${m[2]}`] = msg
          else if (key === 'department') mapped[header.department === OTHER_DEPT ? 'departmentOther' : 'department'] = msg
          else mapped[key] = msg
        })
        setErrors(mapped)
        failed.then(() => showErrors(mapped)) // focus the first bad field once the alert closes
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const startNew = () => {
    setHeader(emptyHeader())
    setItems([newItem()])
    setErrors({})
    setServerError('')
    setCollapsed(new Set())
    setSubmitted(null)
  }

  const errorCount = Object.keys(errors).length
  const grandTotals = totalsByCurrency(items)

  return (
    <div className="page">
      <header className="page-header">
        <img src={logo} alt="HAL – Hanspaul Group" className="brand-logo" width="120" height="47" />
        <h1>Procurement Request Form</h1>
        <p className="no-print">To be completed by the Head of Department. Fields marked * are required.</p>
      </header>

      {submitted ? (
        <Review request={submitted} onNew={startNew} />
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <section className="card">
            <h2>Request Information</h2>
            <div className="grid">
              <Field as="div" label="Department" required error={errors.department} className="span-sm-full">
                <DepartmentSelect
                  value={header.department}
                  options={DEPARTMENTS}
                  onChange={(d) => {
                    setHeader((h) => ({ ...h, department: d }))
                    clearError('department')
                  }}
                />
              </Field>
              {header.department === OTHER_DEPT && (
                <Field label="Specify Department" required error={errors.departmentOther} className="span-sm-full">
                  <input value={header.departmentOther} onChange={setHeaderField('departmentOther')} placeholder="Department name" autoFocus />
                </Field>
              )}
              <Field label="Head of Department" required error={errors.hodName} className="span-sm-full">
                <input value={header.hodName} onChange={setHeaderField('hodName')} placeholder="Full name" />
              </Field>
              <Field label="Request Date" className="span-sm-full">
                <input type="date" value={header.requestDate} onChange={setHeaderField('requestDate')} />
              </Field>
            </div>
          </section>

          <section className="card">
            <div className="section-head">
              <h2>Items / Services <span className="count">{items.length}</span></h2>
            </div>
            {items.map((item, i) => (
              <div key={item.id} id={`item-${item.id}`} className="item-anchor">
                <ItemCard
                  item={item}
                  index={i}
                  errors={errors}
                  canRemove={items.length > 1}
                  collapsed={collapsed.has(item.id)}
                  onToggle={toggleItem}
                  onChange={updateItem}
                  onRemove={removeItem}
                  onDuplicate={duplicateItem}
                />
              </div>
            ))}
            <button type="button" className="btn add" onClick={addItem}>+ Add Item</button>
          </section>

          <section className="card">
            <h2>Summary</h2>
            <TotalsSummary items={items} />
          </section>

          {(errorCount > 0 || serverError) && (
            <div className="error-banner" role="alert">
              {errorCount > 0
                ? `Please fix ${errorCount} field${errorCount > 1 ? 's' : ''} highlighted above.`
                : serverError}
            </div>
          )}

          <div className="action-bar">
            <div className="action-bar-total">
              <span>{items.length} item{items.length > 1 ? 's' : ''}</span>
              {Object.entries(grandTotals).map(([cur, t]) => (
                <strong key={cur}>{t.priced > 0 ? fmt(t.total, cur) : `${cur} ${NOT_PRICED.toLowerCase()}`}</strong>
              ))}
            </div>
            <div className="action-bar-buttons">
              <button type="button" className="btn secondary" onClick={startNew} disabled={submitting}>Clear</button>
              <button type="submit" className="btn" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit'}
              </button>
            </div>
          </div>
        </form>
      )}

      <datalist id="uom-list">{UOMS.map((u) => <option key={u} value={u} />)}</datalist>
    </div>
  )
}
