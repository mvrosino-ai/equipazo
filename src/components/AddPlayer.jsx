import { useState } from 'react'
import { Sheet, toast } from './ui.jsx'
import { ROLES, ROLE_NAME } from '../lib/rules.js'
import { ERAS, eraLabel, norm, clubKey } from '../lib/data.js'
import { store, hasCommunity, community } from '../lib/store.js'

export default function AddPlayer({ sport, g, club = '', onDone, onClose }) {
  const [f, setF] = useState({ n: '', c: 'Argentina', p: '', h: '', a: club, pr: '', e: '2020', t: '' })
  const set = k => e => setF({ ...f, [k]: e.target.value })
  async function save() {
    if (f.n.trim().length < 3) return toast('Poné el nombre completo')
    const p = {
      id: 'c' + Date.now(), custom: 1, sport, g, n: f.n.trim(), c: f.c.trim(), p: f.p, h: f.h.replace('.', ','), a: f.a.trim(),
      pr: f.pr.split(',').map(s => s.trim()).filter(Boolean), e: f.e, $: 5, t: f.t.split(',').map(s => s.trim()).filter(Boolean), x: { src: 'custom' },
    }
    p.k = norm(p.n); p.ck = [p.a, ...p.pr].filter(Boolean).map(clubKey)
    store.addCustom(p)
    if (hasCommunity) community.suggest('player', { ...p, k: undefined, ck: undefined }).catch(() => {})
    toast(`${p.n} cargado`)
    onDone(p)
  }
  return (
    <Sheet onClose={onClose}>
      <h2>Cargar jugador</h2>
      <p className="sub">Para el pibe del club del barrio o el que nos falta. Se guarda en tu teléfono{hasCommunity ? ' y nos llega para sumarlo a la base' : ''}.</p>
      <div className="stack" style={{ marginTop: 12 }}>
        <input placeholder="Nombre y apellido *" value={f.n} onChange={set('n')} />
        <div className="grid2">
          <input placeholder="País" value={f.c} onChange={set('c')} />
          <select value={f.p} onChange={set('p')}>
            <option value="">Posición</option>
            {[...ROLES[sport], 'DT'].map(r => <option key={r} value={r}>{ROLE_NAME[r] || r}</option>)}
          </select>
          <input placeholder="Altura (1,85)" value={f.h} onChange={set('h')} inputMode="decimal" />
          <select value={f.e} onChange={set('e')}>{ERAS.map(e => <option key={e} value={e}>{eraLabel(e)}</option>)}</select>
        </div>
        <input placeholder="Club actual" value={f.a} onChange={set('a')} />
        <input placeholder="Clubes anteriores (separados por coma)" value={f.pr} onChange={set('pr')} />
        <input placeholder="Títulos (separados por coma)" value={f.t} onChange={set('t')} />
        <button className="btn" onClick={save}>Guardar jugador</button>
      </div>
    </Sheet>
  )
}
