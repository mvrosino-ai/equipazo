import { useEffect, useMemo, useState, useDeferredValue } from 'react'
import { loadPlayers, stopListening, playsFor, norm, ERAS, eraLabel, status, countries } from '../lib/data.js'
import { FORMATIONS, BENCH, ROLES, ROLE_NAME, BUDGET, fits } from '../lib/rules.js'
import { store } from '../lib/store.js'
import { Chips, initials, short, toast } from './ui.jsx'
import PlayerSheet from './PlayerSheet.jsx'
import ShareSheet, { teamSubtitle } from './ShareSheet.jsx'
import AddPlayer from './AddPlayer.jsx'

export function newTeam({ sport, g = 'M', mode = 'libre', scope = '', name }) {
  const formation = Object.keys(FORMATIONS[sport])[0]
  const auto = mode === 'seleccion' ? `${scope} ideal` : mode === 'club' ? `${scope} de todos los tiempos` : mode === 'epoca' ? `Mi equipo de los ${scope.slice(2)}` : mode === 'presupuesto' ? 'Mi equipo con presupuesto' : 'Mi equipo ideal'
  return { id: 't' + Date.now(), sport, g, mode, scope, formation, name: name || auto, xi: FORMATIONS[sport][formation].map(() => null), bench: Array(BENCH[sport]).fill(null), dt: null, created: Date.now() }
}

export default function Builder({ initial, onBack }) {
  const [t, setT] = useState(initial)
  const [all, setAll] = useState(null)
  const [q, setQ] = useState('')
  const dq = useDeferredValue(q)
  const [role, setRole] = useState('')
  const [era, setEra] = useState(initial.mode === 'epoca' ? initial.scope : '')
  const [country, setCountry] = useState('')
  const [active, setActive] = useState(null) // {k:'xi'|'bench'|'dt', i}
  const [sheet, setSheet] = useState(null)
  const [cmp, setCmp] = useState(null)
  const [share, setShare] = useState(false)
  const [adding, setAdding] = useState(false)
  const [, bump] = useState(0)

  useEffect(() => { loadPlayers(t.sport, setAll).then(l => setAll(a => (a && a.length > l.length ? a : l))); return () => stopListening(t.sport, setAll) }, [t.sport])
  useEffect(() => { if (initial._resolve && all) setT(resolve(initial._raw, all, t.sport)) }, [all]) // equipos compartidos
  const slots = FORMATIONS[t.sport][t.formation]
  const chosen = [...t.xi, ...t.bench, t.dt].filter(Boolean)
  const ids = new Set(chosen.map(p => p.id))
  const spent = chosen.reduce((s, p) => s + (p.$ || 5), 0)
  const budget = t.mode === 'presupuesto' ? BUDGET[t.sport] : 0

  const pool = useMemo(() => {
    if (!all) return []
    const base = [...store.custom(t.sport), ...all].filter(p => p.g === t.g)
    if (t.mode === 'seleccion') return base.filter(p => p.c === t.scope)
    if (t.mode === 'club') return base.filter(p => playsFor(p, t.scope))
    return base
  }, [all, t.sport, t.g, t.mode, t.scope, adding])

  const wantRole = active?.k === 'xi' ? slots[active.i].role : active?.k === 'dt' ? 'DT' : role
  const results = useMemo(() => {
    const k = norm(dq)
    let r = pool.filter(p => {
      if (k && !p.k.includes(k) && !p.ck.some(c => c.includes(k))) return false
      if (wantRole === 'DT') return true
      if (p.p === 'DT') return false
      if (wantRole && !fits(p, wantRole)) return false
      if (era && p.e !== era) return false
      if (country && p.c !== country) return false
      return true
    })
    const score = p => (wantRole === 'DT' && p.p === 'DT' ? 1000 : 0) + (wantRole && p.p === wantRole ? 50 : 0) + (p.$ || 0) + (p.x?.src?.includes('manual') ? 8 : 0) + (p.p ? 3 : 0)
    return r.sort((a, b) => score(b) - score(a)).slice(0, 80)
  }, [pool, dq, wantRole, era, country])

  const ctry = useMemo(() => countries(pool).slice(0, 40), [pool])

  function place(p, target = active) {
    if (ids.has(p.id)) return toast('Ya está en tu equipo')
    if (budget && spent + (p.$ || 5) > budget) return toast(`Te pasás del presupuesto (${budget})`)
    const n = { ...t, xi: [...t.xi], bench: [...t.bench] }
    let tg = target
    if (!tg) {
      if (p.p === 'DT' && !t.dt) tg = { k: 'dt' }
      else {
        let i = t.xi.findIndex((x, j) => !x && fits(p, slots[j].role) && p.p)
        if (i < 0) i = t.xi.findIndex((x, j) => !x && fits(p, slots[j].role))
        if (i >= 0) tg = { k: 'xi', i }
        else { const b = t.bench.findIndex(x => !x); if (b >= 0) tg = { k: 'bench', i: b } }
      }
    }
    if (!tg) return toast('Equipo completo. Tocá un lugar para cambiarlo.')
    if (tg.k === 'dt') n.dt = p; else n[tg.k][tg.i] = p
    setT(n); setActive(null); setSheet(null); setQ('')
  }
  function removeP(p) {
    setT({ ...t, xi: t.xi.map(x => (x?.id === p.id ? null : x)), bench: t.bench.map(x => (x?.id === p.id ? null : x)), dt: t.dt?.id === p.id ? null : t.dt })
    setSheet(null)
  }
  function tapSlot(k, i, p) {
    if (p) return setSheet(p)
    setActive(active?.k === k && active?.i === i ? null : { k, i })
  }
  function setFormation(f) {
    const prev = t.xi.filter(Boolean)
    const ns = FORMATIONS[t.sport][f]
    const xi = ns.map(() => null)
    const rest = []
    for (const p of prev) { const i = ns.findIndex((s, j) => !xi[j] && fits(p, s.role)); if (i >= 0) xi[i] = p; else rest.push(p) }
    for (const p of rest) { const i = xi.findIndex(x => !x); if (i >= 0) xi[i] = p }
    setT({ ...t, formation: f, xi }); setActive(null)
  }
  function save() { store.saveTeam({ ...t, updated: Date.now() }); toast('Equipo guardado en “Mis equipos”') }
  const full = t.xi.filter(Boolean).length

  return (
    <>
      <div className="top">
        <button className="icon" onClick={onBack} aria-label="Volver">←</button>
        <input value={t.name} onChange={e => setT({ ...t, name: e.target.value })} style={{ fontFamily: 'var(--head)', fontWeight: 700, fontSize: 17, border: 0, background: 'transparent', padding: '6px 0' }} />
        <button className="btn sm" onClick={() => { save(); setShare(true) }} disabled={!full}>Compartir</button>
      </div>
      <div className="pad small muted" style={{ marginTop: 2 }}>{teamSubtitle(t)} · {full}/{slots.length}{budget ? ` · ${spent}/${budget} pts` : ''}</div>
      {budget > 0 && <div className="pad" style={{ marginTop: 6 }}><div className="meter"><i style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }} /></div></div>}
      <Chips items={Object.keys(FORMATIONS[t.sport]).map(f => [f, f])} value={t.formation} onChange={f => f && setFormation(f)} />
      <div className={'field ' + t.sport}>
        <div className="lines" />
        {slots.map((s, i) => {
          const p = t.xi[i]; const on = active?.k === 'xi' && active.i === i
          return (
            <button key={i} className={'slot' + (p ? ' full' : '') + (on ? ' active' : '')} style={{ left: `${s.x}%`, top: `${s.y}%` }} onClick={() => tapSlot('xi', i, p)}>
              <span className="dot">{p ? initials(p.n) : t.sport === 'futbol' ? s.role : s.role.slice(0, 3)}</span>
              <span className="nm">{p ? short(p.n) : ROLE_NAME[s.role] || s.role}</span>
            </button>
          )
        })}
      </div>
      <div className="bench">
        <button className={'bslot' + (t.dt ? ' full' : '') + (active?.k === 'dt' ? ' active' : '')} onClick={() => tapSlot('dt', 0, t.dt)}><small>DT</small><b>{t.dt ? short(t.dt.n) : '+ Elegir'}</b></button>
        {t.bench.map((p, i) => (
          <button key={i} className={'bslot' + (p ? ' full' : '') + (active?.k === 'bench' && active.i === i ? ' active' : '')} onClick={() => tapSlot('bench', i, p)}>
            <small>{t.sport === 'basket' && i === 0 ? '6° hombre' : `Suplente ${i + 1}`}</small><b>{p ? short(p.n) : '+'}</b>
          </button>
        ))}
      </div>

      <div className="pad row" style={{ marginTop: 12 }}>
        <input className="grow" placeholder={active ? `Buscar ${active.k === 'dt' ? 'DT' : active.k === 'xi' ? (ROLE_NAME[slots[active.i].role] || slots[active.i].role).toLowerCase() : 'suplente'}…` : 'Buscar jugador o club…'} value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn ghost sm" onClick={() => setAdding(true)}>+ Cargar</button>
      </div>
      {!active && <Chips items={[['', 'Todas'], ...ROLES[t.sport].map(r => [r, ROLE_NAME[r] || r])]} value={role} onChange={setRole} />}
      {t.mode !== 'epoca' && <Chips items={[['', 'Toda la historia'], ...[...ERAS].reverse().map(e => [e, eraLabel(e)])]} value={era} onChange={setEra} />}
      {['libre', 'epoca', 'presupuesto', 'club'].includes(t.mode) && ctry.length > 1 &&
        <Chips items={[['', 'Todos los países'], ...ctry.map(([c, n]) => [c, `${c} ${n}`])]} value={country} onChange={setCountry} />}

      <div className="list">
        {!all && <div className="empty">Cargando jugadores…</div>}
        {all && results.length === 0 && <div className="empty"><b>No encontramos a nadie</b>Probá con otro filtro o cargalo vos con “+ Cargar”.</div>}
        {results.map(p => (
          <div key={p.id} className="pl">
            <button className="av" onClick={() => setSheet(p)}>{initials(p.n)}</button>
            <button className="grow" style={{ textAlign: 'left' }} onClick={() => setSheet(p)}>
              <b>{p.n}</b><span>{[p.c, ROLE_NAME[p.p] || p.p, p.h && `${p.h} m`, status(p), p.t?.length ? `🏆 ${p.t.length}` : ''].filter(Boolean).join(' · ')}</span>
            </button>
            {budget > 0 && <span className="price">{p.$ || 5}</span>}
            <button className={'add' + (ids.has(p.id) ? ' in' : '')} onClick={() => (ids.has(p.id) ? removeP(p) : place(p))} aria-label="Agregar">{ids.has(p.id) ? '✓' : '+'}</button>
          </div>
        ))}
        {results.length === 80 && <p className="small muted" style={{ textAlign: 'center' }}>Mostramos los primeros 80. Buscá por nombre o filtrá para ver más.</p>}
      </div>
      <div className="pad" style={{ marginTop: 16 }}><button className="btn ghost" style={{ width: '100%' }} onClick={save}>Guardar equipo</button></div>

      {sheet && <PlayerSheet p={sheet} inTeam={ids.has(sheet.id)} compareWith={cmp} onClose={() => { setSheet(null); if (cmp && cmp.id !== sheet.id) setCmp(null) }}
        onAdd={() => place(sheet)} onRemove={() => removeP(sheet)} onCompare={() => { setCmp(sheet); setSheet(null); toast('Elegí otro jugador para comparar') }} />}
      {share && <ShareSheet team={t} onClose={() => setShare(false)} />}
      {adding && <AddPlayer sport={t.sport} g={t.g} onClose={() => setAdding(false)} onDone={p => { setAdding(false); bump(x => x + 1); place(p) }} />}
    </>
  )
}

// Equipo compartido por link -> jugadores reales
function resolve(o, all, sport) {
  const by = new Map(all.map(p => [p.n, p]))
  const r = x => (!x ? null : typeof x === 'string' ? by.get(x) || null : { ...x, id: 'c' + x.n, k: norm(x.n), ck: [], x: { src: 'custom' } })
  const formation = FORMATIONS[sport][o.f] ? o.f : Object.keys(FORMATIONS[sport])[0]
  const n = FORMATIONS[sport][formation].length
  return {
    id: 't' + Date.now(), sport, g: o.g || 'M', mode: o.m || 'libre', scope: o.sc || '', formation, name: o.n || 'Equipo compartido',
    xi: Array.from({ length: n }, (_, i) => r(o.x?.[i])), bench: Array.from({ length: BENCH[sport] }, (_, i) => r(o.b?.[i])), dt: r(o.d), created: Date.now(),
  }
}
