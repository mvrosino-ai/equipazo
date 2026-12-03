import { useEffect, useState } from 'react'

const SHIRT = 'M10 4 L13 3 Q16 6 19 3 L22 4 L29 10 L25 15 L23 13 L23 29 L9 29 L9 13 L7 15 L3 10 Z'
export const Logo = ({ big }) => <span className={'logo' + (big ? ' big' : '')}><svg viewBox="0 0 32 32" aria-hidden="true"><path d={SHIRT} /></svg></span>
export const Jersey = ({ n, kind = '' }) => <span className={'jersey ' + kind}><svg viewBox="0 0 32 32" aria-hidden="true"><path d={SHIRT} /></svg>{n != null && <em>{n}</em>}</span>

const ICONS = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  shirt: <path d="M8 3l2 1a2 2 0 0 0 4 0l2-1 5 4-3 4-2-1v11H8V10l-2 1-3-4z" />,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14.6c2.6.1 4.6 1.8 5.4 4.9" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  flag: <path d="M5 21V4M5 4h12l-2 4 2 4H5" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.6 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5v1.5M12 16v1.5" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  x: <path d="M4 4l16 16M20 4L4 20" />,
  chat: <path d="M4 20l1.5-4.5A8 8 0 1 1 8.5 19z" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  bolt: <path d="M13 3L4 14h7l-1 7 9-11h-7z" />,
  down: <path d="M6 9l6 6 6-6" />, up: <path d="M6 15l6-6 6 6" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  camera: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17 7v.5" /></>,
}
export const Icon = ({ name, size = 20, stroke = 2 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>

export function Seg({ items, value, onChange }) {
  return <div className="seg">{items.map(([v, l]) => <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
}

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
