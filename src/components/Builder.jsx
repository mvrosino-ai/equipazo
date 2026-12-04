import { useEffect, useMemo, useState, useDeferredValue } from 'react'
import { loadPlayers, stopListening, playsFor, norm, ERAS, eraLabel, status, countries } from '../lib/data.js'
import { FORMATIONS, BENCH, ROLES, ROLE_NAME, BUDGET, fits } from '../lib/rules.js'
import { store } from '../lib/store.js'
import { track } from '../lib/api.js'
import { saveCloud, getSession } from '../lib/session.js'
import { Chips, Jersey, Icon, short, toast } from './ui.jsx'
import PlayerSheet from './PlayerSheet.jsx'
import ShareSheet, { teamSubtitle } from './ShareSheet.jsx'
import AddPlayer from './AddPlayer.jsx'
import { teamScore, chemWith } from '../lib/score.js'
import { Sheet } from './ui.jsx'

export function newTeam({ sport, g = 'M', mode = 'libre', scope = '', name, week }) {
  const formation = Object.keys(FORMATIONS[sport])[0]
  const auto = mode === 'seleccion' ? `${scope} ideal` : mode === 'club' ? `${scope} de todos los tiempos` : mode === 'epoca' ? `Mi equipo de los ${scope.slice(2)}` : mode === 'presupuesto' ? 'Mi equipo con presupuesto' : 'Mi equipo ideal'
  return { id: 't' + Date.now(), sport, g, mode, scope, formation, name: name || auto, xi: FORMATIONS[sport][formation].map(() => null), bench: Array(BENCH[sport]).fill(null), dt: null, created: Date.now(), ...(week ? { week } : {}) }
}

export default function Builder({ initial, onBack, onSubmitChallenge }) {
  const [t, setT] = useState(initial)
  const [all, setAll] = useState(null)
  const [q, setQ] = useState('')
  const dq = useDeferredValue(q)
  const [role, setRole] = useState('')
  const [era, setEra] = useState(initial.mode === 'epoca' ? initial.scope : '')
  const [country, setCountry] = useState('')
  const [club, setClub] = useState('')
  const [active, setActive] = useState(null) // {k:'xi'|'bench'|'dt', i}
  const [sheet, setSheet] = useState(null)
  const [cmp, setCmp] = useState(null)
  const [share, setShare] = useState(false)
  const [adding, setAdding] = useState(false)
  const [, bump] = useState(0)

  useEffect(() => { loadPlayers(t.sport, setAll).then(l => setAll(a => (a && a.length > l.length ? a : l))); return () => stopListening(t.sport, setAll) }, [t.sport])
  useEffect(() => { if (initial._resolve && all) setT(resolve(initial._raw, all, t.sport)) }, [all]) // equipos compartidos
  useEffect(() => { // métricas: equipo nuevo
    if (!initial._resolve && !initial.xi.some(Boolean)) track('team_start', { sport: initial.sport, mode: initial.mode, scope: initial.scope || '', g: initial.g, weekly: !!initial.week, challenge: !!initial._challenge })
  }, [])
  const isFull = t.xi.every(Boolean)
  const [wasFull, setWasFull] = useState(!!initial._resolve || initial.xi.every(Boolean))
  useEffect(() => {
    if (isFull && !wasFull) { setWasFull(true); track('team_complete', { sport: t.sport, mode: t.mode, scope: t.scope || '', challenge: !!initial._challenge, xi: t.xi.map(p => p.n) }) }
  }, [isFull])
  const slots = FORMATIONS[t.sport][t.formation]
  const chosen = [...t.xi, ...t.bench, t.dt].filter(Boolean)
  const ids = new Set(chosen.map(p => p.id))
  const spent = chosen.reduce((s, p) => s + (p.$ || 5), 0)
  const budget = t.mode === 'presupuesto' ? BUDGET[t.sport] : 0
  const emptyXI = t.xi.filter(x => !x).length
  const maxPrice = budget ? budget - spent - 5 * Math.max(0, emptyXI - (active?.k === 'xi' || !active ? 1 : 0)) : Infinity // reserva para completar los titulares

  const [wideSel, setWide] = useState(null) // null = automático
  const { base, home } = useMemo(() => {
    if (!all) return { base: [], home: [] }
    const b = [...store.custom(t.sport), ...all].filter(p => p.g === t.g)
    const h = t.mode === 'seleccion' ? b.filter(p => p.c === t.scope) : t.mode === 'club' ? b.filter(p => playsFor(p, t.scope)) : b
    return { base: b, home: h }
  }, [all, t.sport, t.g, t.mode, t.scope, adding])
  const narrow = t.mode === 'seleccion' || t.mode === 'club'
  const wide = narrow && (wideSel ?? (all ? home.length < 5 : false))
  const homeIds = useMemo(() => new Set(home.map(p => p.id)), [home])
  const pool = !narrow ? base : wide ? base : home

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
      if (club && p.a !== club && !(p.pr || []).includes(club)) return false
      if (budget && !ids.has(p.id) && (p.$ || 5) > maxPrice) return false // solo lo que te alcanza
      return true
    })
    const chem = !k && active ? 1 : 0
    const score = p => (chem ? chemWith(p, t) * 2 : 0) + (wide && homeIds.has(p.id) ? 500 : 0) + (wantRole === 'DT' && p.p === 'DT' ? 1000 : 0) + (wantRole && p.p === wantRole ? 50 : 0) + (p.$ || 0) + (p.x?.src?.includes('manual') ? 8 : 0) + (p.p ? 3 : 0)
    return r.sort((a, b) => score(b) - score(a)).slice(0, 80)
  }, [pool, dq, wantRole, era, country, club, wide, homeIds, maxPrice, active, t.xi])

  const ctry = useMemo(() => countries(pool).sort((a, b) => a[0].localeCompare(b[0], 'es')), [pool])
  const clubOpts = useMemo(() => { // clubes del grupo filtrado (país/época), alfabéticos
    const m = new Map()
    for (const p of pool) { if (country && p.c !== country) continue; if (era && p.e !== era) continue; for (const c of [p.a, ...(p.pr || [])]) if (c && c !== 'R') m.set(c, (m.get(c) || 0) + 1) }
    return [...m.entries()].filter(([, n]) => n >= 2).sort((a, b) => a[0].localeCompare(b[0], 'es')).slice(0, 400)
  }, [pool, country, era])
  useEffect(() => { if (club && !clubOpts.some(([c]) => c === club)) setClub('') }, [clubOpts])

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
    if (tg.k === 'xi' && n.xi.every(Boolean) && !t.xi.every(Boolean)) toast('¡Once completo! Ya podés compartirlo')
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
  async function save() {
    const n = { ...t, updated: Date.now() }
    store.saveTeam(n)
    track('team_save', { sport: t.sport, mode: t.mode })
    if (getSession().user) toast((await saveCloud(n)) ? 'Guardado en tu cuenta' : 'Guardado en este celular (sin conexión)')
    else toast('Guardado en este celular. Entrá con Google para tenerlo en todos lados')
  }
  const full = t.xi.filter(Boolean).length
  const sc = useMemo(() => teamScore(t), [t])
  const [draft, setDraft] = useState(false)
  const missing = t.xi.findIndex(x => !x)
  const nums = (() => { // dorsales sin repetir: el real si está libre, si no uno del puesto
    const used = new Set(), out = []
    t.xi.forEach((p, i) => { if (!p) return; let n = +p.x?.num || 0; if (!n || used.has(n)) { n = slots.length - i; while (used.has(n)) n = n + 11 > 99 ? 1 : n + 11 } used.add(n); out[i] = n })
    return out
  })()

  return (
    <>
      <div className="top">
        <button className="icon" onClick={onBack} aria-label="Volver"><Icon name="back" stroke={2.4} /></button>
        <input aria-label="Nombre del equipo" value={t.name} onChange={e => setT({ ...t, name: e.target.value })} style={{ fontFamily: 'var(--head)', fontWeight: 800, fontSize: 19, border: 0, background: 'transparent', padding: '6px 0', flex: 1, minWidth: 0 }} />
        {(initial._challenge || initial._league)
          ? <button className="btn sm" onClick={() => onSubmitChallenge(t, sc)} disabled={!isFull}>Enviar</button>
          : <button className="btn sm" onClick={() => { save(); setShare(true); track('share_open', { sport: t.sport }) }} disabled={!full}>Compartir</button>}
      </div>
      <div className="pad row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <span className="small muted" style={{ fontWeight: 700 }}>{teamSubtitle(t)}</span>
        <span className="count">{full} de {slots.length}</span>
      </div>
      {budget > 0 && <div className="pad" style={{ marginBottom: 10 }}>
        <div className="row tiny" style={{ justifyContent: 'space-between', fontWeight: 800, color: 'var(--muted)', marginBottom: 6 }}><span>Presupuesto</span><span>{spent} / {budget} pts</span></div>
        <div className="meter"><i style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }} /></div>
      </div>}
      <Chips items={Object.keys(FORMATIONS[t.sport]).map(f => [f, f])} value={t.formation} onChange={f => f && setFormation(f)} />
      <div className={'field ' + t.sport}>
        <div className="lines"><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /></div>
        {slots.map((s, i) => {
          const p = t.xi[i]; const on = active?.k === 'xi' && active.i === i
          return (
            <button key={i + (p ? p.id : '')} className={'slot' + (p ? ' full' : '') + (on ? ' active' : '')} style={{ left: `${s.x}%`, top: `${s.y}%` }} onClick={() => tapSlot('xi', i, p)} aria-label={p ? p.n : `Elegir ${ROLE_NAME[s.role] || s.role}`}>
              {p ? <Jersey n={nums[i]} kind={s.role === 'ARQ' ? 'gk' : ''} /> : <span className="plus">+</span>}
              <span className="nm">{p ? short(p.n) : on ? '¿Quién va?' : ROLE_NAME[s.role] || s.role}</span>
            </button>
          )
        })}
      </div>
      <div className={'tip' + (missing < 0 ? ' done' : '')}>
        <span>{missing < 0 ? '✓' : '!'}</span>
        <span>{missing >= 0 ? <><b>Te falta: {(ROLE_NAME[slots[missing].role] || slots[missing].role).toLowerCase()}.</b> Tocá el lugar vacío y elegilo abajo.</>
          : initial._challenge ? <><b>¡Listo!</b> Tocá “Enviar” para comparar con el equipo de {initial._challenge.creator}.</>
          : initial._league ? <><b>¡Listo!</b> Tocá “Enviar” para sumar tu nota en {initial._league.name}.</>
          : (t.dt && t.bench.every(Boolean)) ? <><b>¡Qué equipazo!</b> Ya podés compartirlo.</> : <><b>¡Titulares completos!</b> Sumá suplentes y DT, o compartilo ya.</>}</span>
      </div>
      {sc && <ScoreBar sc={sc} />}
      {missing >= 0 && all && <div className="pad" style={{ marginTop: 8 }}><button className="btn soft" style={{ width: '100%' }} onClick={() => { setDraft(true); track('draft_open', { sport: t.sport }) }}>🎲 ¿Sin ideas? Probá el Draft: elegí entre 3 al azar</button></div>}
      <div className="label" style={{ marginTop: 6, padding: '6px 18px 8px' }}>Banco y DT · {t.bench.filter(Boolean).length} de {t.bench.length} suplentes</div>
      <div className="bench">
        <button className={'bslot' + (t.dt ? ' full' : '') + (active?.k === 'dt' ? ' active' : '')} onClick={() => tapSlot('dt', 0, t.dt)}>
          {t.dt ? <><Jersey kind="dt" /><small>DT</small><b>{short(t.dt.n)}</b></> : <><span className="plus">+</span><small>DT</small></>}
        </button>
        {t.bench.map((p, i) => {
          const lb = t.sport === 'basket' && i === 0 ? '6° hombre' : `Sup. ${i + 1}`
          return (
            <button key={i} className={'bslot' + (p ? ' full' : '') + (active?.k === 'bench' && active.i === i ? ' active' : '')} onClick={() => tapSlot('bench', i, p)}>
              {p ? <><Jersey /><small>{lb}</small><b>{short(p.n)}</b></> : <><span className="plus">+</span><small>{lb}</small></>}
            </button>
          )
        })}
      </div>

      {narrow && all && <div className="pad" style={{ marginTop: 14 }}>
        <div className="seg">
          <button className={!wide ? 'on' : ''} onClick={() => setWide(false)}>{t.mode === 'club' ? 'Del club' : `Solo ${t.scope}`} · {home.length.toLocaleString('es-AR')}</button>
          <button className={wide ? 'on' : ''} onClick={() => setWide(true)}>Todos los jugadores</button>
        </div>
        {home.length < 5 && <p className="small muted" style={{ margin: '8px 2px 0', fontWeight: 600 }}>{home.length === 0 ? `Todavía no tenemos jugadores de ${t.scope}.` : `Tenemos pocos jugadores de ${t.scope}.`} {wide ? ` Te mostramos de todos lados${t.mode === 'club' ? ' (los del club primero)' : ''}.` : ' Tocá “Todos los jugadores” para sumar de otros lados.'} ¿Conocés a los del club? Sumalos con “+ Cargar”.</p>}
      </div>}
      <div className="pad row" style={{ marginTop: narrow ? 10 : 14, marginBottom: 8 }}>
        <input className="grow" placeholder={active ? `Buscar ${active.k === 'dt' ? 'DT' : active.k === 'xi' ? (ROLE_NAME[slots[active.i].role] || slots[active.i].role).toLowerCase() : 'suplente'}…` : 'Buscar jugador o club…'} value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn ghost sm" style={{ borderRadius: 14, padding: '11px 14px' }} onClick={() => setAdding(true)}>+ Cargar</button>
      </div>
      <div className="filters pad">
        {!active && <label className={'fsel' + (role ? ' on' : '')}><span>Puesto</span><select value={role} onChange={e => setRole(e.target.value)}><option value="">Todos</option>{ROLES[t.sport].map(r => <option key={r} value={r}>{ROLE_NAME[r] || r}</option>)}</select></label>}
        {t.mode !== 'epoca' && <label className={'fsel' + (era ? ' on' : '')}><span>Época</span><select value={era} onChange={e => setEra(e.target.value)}><option value="">Todas</option>{[...ERAS].reverse().map(e => <option key={e} value={e}>{eraLabel(e)}</option>)}</select></label>}
        {(t.mode !== 'seleccion' || wide) && ctry.length > 1 && <label className={'fsel' + (country ? ' on' : '')}><span>País</span><select value={country} onChange={e => setCountry(e.target.value)}><option value="">Todos</option>{ctry.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}</select></label>}
        {t.mode !== 'club' && clubOpts.length > 1 && <label className={'fsel' + (club ? ' on' : '')}><span>Club</span><select value={club} onChange={e => setClub(e.target.value)}><option value="">Todos</option>{clubOpts.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}</select></label>}
        {(role || era || country || club) && <button className="fclear" onClick={() => { setRole(''); setEra(t.mode === 'epoca' ? era : ''); setCountry(''); setClub('') }}>Limpiar</button>}
      </div>

      <div className="list" style={{ marginTop: 6 }}>
        {active && !dq && all && results.length > 0 && <div className="label" style={{ padding: '4px 2px' }}>✨ Sugeridos para este lugar (los primeros combinan con tu equipo)</div>}
        {!all && <div className="empty">Calentando a los jugadores…</div>}
        {all && results.length === 0 && <div className="empty"><b>No encontramos a nadie</b>Probá con otro filtro o cargalo vos con “+ Cargar”.</div>}
        {results.map(p => (
          <div key={p.id} className="pl">
            <button className="av" onClick={() => setSheet(p)} aria-label={`Ver ficha de ${p.n}`}><Jersey kind={p.p === 'ARQ' ? 'gk' : p.p === 'DT' ? 'dt' : ''} /></button>
            <button className="grow" style={{ textAlign: 'left' }} onClick={() => setSheet(p)}>
              <b>{p.n}</b><span>{[ROLE_NAME[p.p] || p.p, p.c, p.h && `${p.h} m`, status(p)].filter(Boolean).join(' · ')}</span>
              {p.t?.length > 0 && <span className="ach">{p.t.slice(0, 2).join(' · ')}{p.t.length > 2 ? ` · +${p.t.length - 2}` : ''}</span>}
            </button>
            {budget > 0 && <span className="price">{p.$ || 5}</span>}
            <button className={'add' + (ids.has(p.id) ? ' in' : '')} onClick={() => (ids.has(p.id) ? removeP(p) : place(p))} aria-label={ids.has(p.id) ? 'Quitar' : 'Agregar'}>{ids.has(p.id) ? '✓' : '+'}</button>
          </div>
        ))}
        {results.length === 80 && <p className="small muted" style={{ textAlign: 'center' }}>Mostramos los primeros 80. Buscá por nombre o filtrá para ver más.</p>}
      </div>
      <div className="pad" style={{ marginTop: 16 }}><button className="btn ghost" style={{ width: '100%' }} onClick={save}>Guardar equipo</button></div>

      {sheet && <PlayerSheet p={sheet} inTeam={ids.has(sheet.id)} compareWith={cmp} onClose={() => { setSheet(null); if (cmp && cmp.id !== sheet.id) setCmp(null) }}
        onAdd={() => place(sheet)} onRemove={() => removeP(sheet)} onCompare={() => { setCmp(sheet); setSheet(null); toast('Elegí otro jugador para comparar') }} />}
      {share && <ShareSheet team={t} score={sc} onClose={() => setShare(false)} />}
      {draft && <Draft t={t} slots={slots} pool={pool} ids={ids} budget={budget} maxPrice={maxPrice} onPick={(p, i) => place(p, { k: 'xi', i })} onClose={() => setDraft(false)} />}
      {adding && <AddPlayer sport={t.sport} g={t.g} club={t.mode === 'club' ? t.scope.replace(/ \((.*)\)$/, ' $1') : ''} onClose={() => setAdding(false)} onDone={p => { setAdding(false); bump(x => x + 1); place(p) }} />}
    </>
  )
}

export function ScoreBar({ sc, compact }) {
  return (
    <div className={'scorebar' + (compact ? ' compact' : '')}>
      <div className="sb-total"><b>{sc.total}</b><span>{sc.label}</span></div>
      <div className="sb-parts">
        {[['Calidad', sc.calidad], ['Química', sc.quimica], ['Equilibrio', sc.equilibrio]].map(([l, v]) => (
          <div key={l} className="sb-row"><span>{l}</span><div className="meter"><i style={{ width: `${v}%` }} /></div><b>{v}</b></div>
        ))}
      </div>
    </div>
  )
}

// Draft: para cada lugar vacío, 3 opciones al azar entre los mejores de ese puesto
function Draft({ t, slots, pool, ids, budget, maxPrice, onPick, onClose }) {
  const i = t.xi.findIndex(x => !x)
  const [seed, setSeed] = useState(0)
  const opts = useMemo(() => {
    if (i < 0) return []
    const role = slots[i].role
    const c = pool.filter(p => p.p && p.p !== 'DT' && fits(p, role) && !ids.has(p.id) && (!budget || (p.$ || 5) <= maxPrice))
      .sort((a, b) => (b.$ || 5) - (a.$ || 5)).slice(0, 120)
    const out = []
    const bag = [...c]
    while (out.length < 3 && bag.length) out.push(bag.splice(Math.floor(Math.pow(Math.random(), 1.6) * bag.length), 1)[0])
    return out
  }, [i, seed, pool.length])
  if (i < 0) return <Sheet onClose={onClose}><h2>¡Draft completo!</h2><p className="sub">Ya tenés los titulares. Mirá tu nota y compartilo.</p><button className="btn" style={{ width: '100%', marginTop: 14 }} onClick={onClose}>Ver mi equipo</button></Sheet>
  return (
    <Sheet onClose={onClose}>
      <span className="pill" style={{ marginBottom: 8, display: 'inline-block' }}>Draft · lugar {t.xi.filter(Boolean).length + 1} de {slots.length}</span>
      <h2>Elegí tu {(ROLE_NAME[slots[i].role] || slots[i].role).toLowerCase()}</h2>
      <div className="stack" style={{ marginTop: 12 }}>
        {opts.length === 0 && <div className="empty">No hay opciones para este puesto.</div>}
        {opts.map(p => (
          <button key={p.id} className="card draftopt" onClick={() => { onPick(p, i); track('draft_pick', { sport: t.sport }) }}>
            <b>{p.n}</b><span>{[p.c, p.e && `años ${String(p.e).slice(2)}`, p.a].filter(Boolean).join(' · ')}</span>
            {p.t?.length > 0 && <small>{p.t.slice(0, 2).join(' · ')}</small>}
          </button>
        ))}
      </div>
      <button className="btn ghost sm" style={{ width: '100%', marginTop: 12 }} onClick={() => setSeed(seed + 1)}>Otras 3 opciones</button>
    </Sheet>
  )
}

// Equipo compartido por link -> jugadores reales
export function resolveTeam(o, all, sport) { return resolve(o, all, sport) }
function resolve(o, all, sport) {
  const by = new Map(all.map(p => [p.n, p]))
  const r = x => (!x ? null : typeof x === 'string' ? by.get(x) || null : { ...x, id: 'c' + x.n, k: norm(x.n), ck: [], x: { src: 'custom' } })
  const formation = FORMATIONS[sport][o.f] ? o.f : Object.keys(FORMATIONS[sport])[0]
  const n = FORMATIONS[sport][formation].length
  return {
    id: o.id || 't' + Date.now(), ...(o.w ? { week: o.w } : {}), sport, g: o.g || 'M', mode: o.m || 'libre', scope: o.sc || '', formation, name: o.n || 'Equipo compartido',
    xi: Array.from({ length: n }, (_, i) => r(o.x?.[i])), bench: Array.from({ length: BENCH[sport] }, (_, i) => r(o.b?.[i])), dt: r(o.d), created: Date.now(),
  }
}
