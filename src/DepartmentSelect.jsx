import { useId, useRef, useState } from 'react'

/**
 * Searchable single-select (combobox). Type to filter, arrow keys + Enter to pick,
 * or tap an option. Only values from `options` can be selected.
 */
export default function DepartmentSelect({ value, onChange, options, placeholder = 'Search department…' }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const listId = useId()

  const q = query.trim().toLowerCase()
  const filtered = q ? options.filter((o) => o.toLowerCase().includes(q)) : options

  const openList = () => {
    setOpen(true)
    setActive(Math.max(0, filtered.indexOf(value)))
  }
  const close = () => {
    setOpen(false)
    setQuery('')
  }
  const choose = (opt) => {
    onChange(opt)
    close()
    inputRef.current?.blur()
  }
  const move = (delta) => {
    if (!open) return openList()
    const next = (active + delta + filtered.length) % filtered.length
    setActive(next)
    listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' })
  }

  const onKeyDown = (e) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        move(1)
        break
      case 'ArrowUp':
        e.preventDefault()
        move(-1)
        break
      case 'Enter':
        if (open) {
          e.preventDefault() // don't submit the form
          if (filtered[active]) choose(filtered[active])
        }
        break
      case 'Escape':
        if (open) {
          e.preventDefault()
          close()
        }
        break
      case 'Tab':
        // picking the single remaining match on Tab is convenient
        if (open && q && filtered.length === 1) choose(filtered[0])
        else close()
        break
    }
  }

  const highlight = (text) => {
    if (!q) return text
    const i = text.toLowerCase().indexOf(q)
    if (i < 0) return text
    return (
      <>
        {text.slice(0, i)}
        <mark>{text.slice(i, i + q.length)}</mark>
        {text.slice(i + q.length)}
      </>
    )
  }

  return (
    <div className={`combo ${open ? 'open' : ''}`}>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && filtered[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={open ? query : value}
        placeholder={open && value ? value : placeholder}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={openList}
        onClick={() => !open && openList()}
        onBlur={close}
        onKeyDown={onKeyDown}
      />
      <span className="combo-icon" aria-hidden="true">
        {open ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        ) : (
          <svg width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 1l5 5 5-5" /></svg>
        )}
      </span>
      {open && (
        <ul className="combo-list" role="listbox" id={listId} ref={listRef}>
          {filtered.length === 0 && <li className="combo-empty">No department matches “{query}”</li>}
          {filtered.map((opt, i) => (
            <li
              key={opt}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={opt === value}
              className={`${i === active ? 'active' : ''} ${opt === value ? 'selected' : ''}`}
              // mousedown + preventDefault keeps focus in the input so blur doesn't close first
              onMouseDown={(e) => {
                e.preventDefault()
                choose(opt)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span>{highlight(opt)}</span>
              {opt === value && <span className="combo-check">✓</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
