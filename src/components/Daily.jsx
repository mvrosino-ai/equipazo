// Juego diario: adiviná el jugador del día en 6 intentos (uno de fútbol y uno de básquet).
import { useEffect, useMemo, useState } from 'react'
import { loadPlayers, norm } from '../lib/data.js'
import { ROLE_NAME } from '../lib/rules.js'
import { Icon, Seg, toast } from './ui.jsx'
import { track } from '../lib/api.js'
import { getFav } from '../lib/session.js'

const MAX = 6
export function dayNumber(d = new Date()) {
  const ar = new Date(d.getTime() - 3 * 3600e3) // hora argentina
  return Math.floor(Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), ar.getUTCDate()) / 864e5) - 20793 // #1 = 7/12/2026
}
const hash = n => { let x = (n * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x ^ (x >>> 13)) >>> 0 }

// candidatos: jugadores conocidos con datos completos
export function dailyPool(all) {
  const min = all[0]?.id?.[0] === 'b' ? 13 : 16
  return all.filter(p => p.g === 'M' && p.p && p.p !== 'DT' && p.c && p.e && p.h && (p.$ || 0) >= min && p.t?.length)
    .sort((a, b) => a.n.localeCompare(b.n))
}
export function dailyPlayer(all, day, sport) {
  const pool = dailyPool(all)
  return pool.length ? pool[hash(day * 7 + (sport === 'basket' ? 3 : 0)) % pool.length] : null
}
// candidatos para escribir: solo jugadores conocidos (así la lista no tiene miles de nombres)
export function guessPool(all) {
  return all.filter(p => p.g === 'M' && p.p && p.p !== 'DT' && ((p.$ || 0) >= 14 || ((p.$ || 0) >= 9 && p.t?.length)))
}
const H = p => parseFloat(String(p.h || '').replace(',', '.')) || 0
export function compare(g, s) {
  const club = g.ck.some(c => c && s.ck.includes(c))
  const cmp = (a, b) => (a === b ? 'ok' : a < b ? 'up' : 'down')
  return {
    pais: g.c === s.c ? 'ok' : 'no',
    puesto: g.p === s.p ? 'ok' : 'no',
    epoca: cmp(+g.e, +s.e),
    altura: Math.abs(H(g) - H(s)) < 0.015 ? 'ok' : cmp(H(g), H(s)),
    club: club ? 'ok' : 'no',
    win: g.id === s.id,
  }
}
const EMO = { ok: '🟩', no: '⬛', up: '🟨', down: '🟨' }
const ARROW = { up: '⬆️', down: '⬇️' }

export default function Daily({ onBack }) {
  const [sport, setSport] = useState(getFav() || 'futbol')
  const [all, setAll] = useState(null)
  const day = dayNumber()
  const key = `equipazo:daily:${day}:${sport}`
  const [guesses, setGuesses] = useState([])
  const [q, setQ] = useState('')
  useEffect(() => { setAll(null); loadPlayers(sport).then(setAll) }, [sport])
  useEffect(() => { try { setGuesses(JSON.parse(localStorage.getItem(key) || '[]')) } catch { setGuesses([]) } }, [key])
  const secret = useMemo(() => (all ? dailyPlayer(all, day, sport) : null), [all, day, sport])
  const byName = useMemo(() => new Map((all || []).map(p => [p.n, p])), [all])
  const rows = guesses.map(n => byName.get(n)).filter(Boolean).map(g => ({ g, r: compare(g, secret) }))
  const won = rows.some(x => x.r.win)
  const over = won || rows.length >= MAX
  const gpool = useMemo(() => (all ? guessPool(all) : []), [all])
  const opts = useMemo(() => {
    const k = norm(q)
    if (!all || k.length < 2) return []
    return gpool.filter(p => p.k.includes(k) && !guesses.includes(p.n))
      .sort((a, b) => (b.$ || 0) - (a.$ || 0)).slice(0, 8)
  }, [q, gpool, guesses])
  // pistas: arrancás con 2 y se destapa una más por cada intento fallado
  const clubs = secret ? [secret.a, ...(secret.pr || [])].filter(c => c && c !== 'R') : []
  const hints = secret ? [
    ['Puesto', ROLE_NAME[secret.p] || secret.p],
    ['Época', `Años ${String(secret.e).slice(2)}`],
    ['País', secret.c],
    ['Altura', secret.h ? `${secret.h} m` : '—'],
    ['Jugó en', clubs[clubs.length - 1] || clubs[0] || '—'],
    ['Ganó', secret.t?.[0] || '—'],
    ['Iniciales', secret.n.split(/\s+/).map(w => w[0]).join('. ') + '.'],
  ] : []
  const shown = Math.min(hints.length, 2 + rows.filter(x => !x.r.win).length)

  function guess(p) {
    if (over) return
    const ng = [...guesses, p.n]
    setGuesses(ng); setQ('')
    try { localStorage.setItem(key, JSON.stringify(ng)) } catch {}
    const r = compare(p, secret)
    if (ng.length === 1) track('daily_play', { sport, day })
    if (r.win) { track('daily_win', { sport, day, n: ng.length }); toast('¡La pegaste! 🎉') }
    else if (ng.length >= MAX) toast('Uh, se terminaron los intentos')
  }
  async function share() {
    const grid = rows.map(({ r }) => [r.pais, r.puesto, r.epoca, r.altura, r.club].map(v => EMO[v]).join('')).join('\n')
    const text = `Equipazo diario #${day} ${sport === 'basket' ? '🏀' : '⚽'} ${won ? rows.length : 'X'}/${MAX}\n${grid}\n¿Lo adivinás? equipazo.dev.ar/#diario`
    if (navigator.share) { try { await navigator.share({ text }); return } catch (e) { if (e?.name === 'AbortError') return } }
    try { await navigator.clipboard.writeText(text); toast('Resultado copiado') } catch { prompt('Copiá tu resultado', text) }
  }

  return (
    <>
      <div className="top"><button className="icon" onClick={onBack} aria-label="Volver"><Icon name="back" stroke={2.4} /></button><h1>Jugador del día</h1></div>
      <div className="pad stack">
        <Seg items={[['futbol', 'Fútbol'], ['basket', 'Básquet']]} value={sport} onChange={setSport} />
        <p className="small muted" style={{ margin: 0, fontWeight: 600 }}>Adiviná el jugador en {MAX} intentos con las pistas. Cada nombre que probás te dice qué coincide: 🟩 igual · 🟨 cerca (la flecha indica para dónde) · ⬛ no.</p>
        {!all && <div className="empty">Cargando…</div>}
        {all && !secret && <div className="empty">Hoy no hay jugador. Volvé mañana.</div>}
        {all && secret && <>
          <div className="card hints">
            <div className="lc-title">Pistas {over ? '' : `· ${shown} de ${hints.length}`}</div>
            <div className="hgrid">
              {hints.map(([k, v], i) => (
                <div key={k} className={'hint' + (i < shown || over ? '' : ' locked')}><span>{k}</span><b>{i < shown || over ? v : '🔒'}</b></div>
              ))}
            </div>
            {!over && <p className="tiny muted" style={{ margin: '8px 0 0' }}>Cada intento fallado destapa una pista nueva.</p>}
          </div>
          {rows.length > 0 && <div className="dgrid head"><span>Jugador</span><span>País</span><span>Puesto</span><span>Época</span><span>Altura</span><span>Club</span></div>}
          {rows.map(({ g, r }) => (
            <div key={g.id} className="dgrid">
              <span className="dn">{g.n}</span>
              <span className={'dc ' + r.pais}>{g.c}</span>
              <span className={'dc ' + r.puesto}>{(ROLE_NAME[g.p] || g.p).slice(0, 7)}</span>
              <span className={'dc ' + (r.epoca === 'ok' ? 'ok' : 'near')}>{String(g.e).slice(2)}s {ARROW[r.epoca] || ''}</span>
              <span className={'dc ' + (r.altura === 'ok' ? 'ok' : 'near')}>{g.h} {ARROW[r.altura] || ''}</span>
              <span className={'dc ' + r.club}>{r.club === 'ok' ? 'Sí' : 'No'}</span>
            </div>
          ))}
          {!over && <div style={{ position: 'relative' }}>
            <input placeholder={`Intento ${rows.length + 1} de ${MAX}: escribí un nombre…`} value={q} onChange={e => setQ(e.target.value)} autoComplete="off" />
            {opts.length > 0 && <div className="dopts">{opts.map(p => <button key={p.id} onClick={() => guess(p)}><b>{p.n}</b><span>{[p.c, ROLE_NAME[p.p] || p.p].filter(Boolean).join(' · ')}</span></button>)}</div>}
          </div>}
          {over && <div className="hero">
            <span className="pill">{won ? `¡Lo sacaste en ${rows.length}!` : 'Era…'}</span>
            <h2>{secret.n}</h2>
            <p>{[secret.c, ROLE_NAME[secret.p] || secret.p, secret.a !== 'R' && secret.a, secret.t?.[0]].filter(Boolean).join(' · ')}</p>
            <button className="btn" onClick={share}>Compartir resultado</button>
          </div>}
          {over && <p className="tiny muted" style={{ textAlign: 'center' }}>Mañana hay otro. Probá también el de {sport === 'basket' ? 'fútbol' : 'básquet'} 👆</p>}
        </>}
      </div>
    </>
  )
}
