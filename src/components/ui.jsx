import { useEffect, useState } from 'react'

export const Logo = () => <span className="logo">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>

export function Sheet({ onClose, children }) {
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()}><div className="grab" />{children}</div>
    </div>
  )
}

let push
export const toast = msg => push && push(msg)
export function Toaster() {
  const [m, setM] = useState(null)
  useEffect(() => {
    let t
    push = x => { setM(x); clearTimeout(t); t = setTimeout(() => setM(null), 2400) }
  }, [])
  return m ? <div className="toast">{m}</div> : null
}

export const initials = n => n.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
export const short = n => {
  const w = n.split(' ')
  return w.length > 1 && n.length > 13 ? w.slice(1).join(' ') : n
}

export function Chips({ items, value, onChange }) {
  return (
    <div className="chips">
      {items.map(([v, l]) => <button key={v} className={'chip' + (v === value ? ' on' : '')} onClick={() => onChange(v === value && v !== '' ? '' : v)}>{l}</button>)}
    </div>
  )
}
