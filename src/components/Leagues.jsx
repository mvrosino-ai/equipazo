// Ligas de amigos: cada semana todos juegan el desafío semanal y suman la nota de su equipo.
import { useEffect, useState } from 'react'
import { Sheet, Icon, Seg, toast, short } from './ui.jsx'
import { api, track } from '../lib/api.js'
import { useSession, requireLogin, getFav } from '../lib/session.js'
import { decodeTeam } from '../lib/store.js'
import { weekly } from '../lib/rules.js'

export function LeaguesList({ onOpen }) {
  const { user } = useSession()
  const [list, setList] = useState(null)
  const [creating, setCreating] = useState(false)
  useEffect(() => { if (user) api('leagues').then(r => setList(r.leagues)).catch(() => setList([])); else setList([]) }, [user?.id])
  return (
    <div className="stack">
      <div className="darkcard">
        <span className="pill">Ligas de amigos</span>
        <h2>Tu liga, tus reglas</h2>
        <p>Armá una liga con tus amigos. Cada semana todos juegan el desafío semanal y suman la nota de su equipo. ¿Quién sale campeón?</p>
        <button className="btn" onClick={() => (requireLogin('Para crear una liga entrá con tu cuenta.') ? setCreating(true) : null)}>Crear una liga</button>
      </div>
      {list === null && <div className="empty">Cargando…</div>}
      {list?.map(l => (
        <button key={l.id} className="card row" style={{ textAlign: 'left' }} onClick={() => onOpen(l.id)}>
          <span style={{ fontSize: 26 }}>{l.sport === 'basket' ? '🏀' : '⚽'}</span>
          <div className="grow"><b style={{ fontFamily: 'var(--head)', fontSize: 16 }}>{l.name}</b><div className="small muted">{l.members} {l.members === 1 ? 'jugador' : 'jugadores'}</div></div>
          <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--muted)' }}>›</span>
        </button>
      ))}
      {user && list?.length === 0 && <div className="invite"><b>Todavía no estás en ninguna liga</b>Creá una o pedile el link a un amigo.</div>}
      {creating && <CreateLeague onClose={() => setCreating(false)} onCreated={id => { setCreating(false); onOpen(id) }} />}
    </div>
  )
}

function CreateLeague({ onClose, onCreated }) {
  const [name, setName] = useState('')
  const [sport, setSport] = useState(getFav() || 'futbol')
  const [busy, setBusy] = useState(false)
  async function create() {
    setBusy(true)
    try { const r = await api('leagues', { method: 'POST', body: { action: 'create', name, sport } }); track('league_create', { sport }); onCreated(r.id) }
    catch (e) { toast(e.message); setBusy(false) }
  }
  return (
    <Sheet onClose={onClose}>
      <h2>Nueva liga</h2>
      <label className="label" htmlFor="ln" style={{ marginTop: 12 }}>Nombre</label>
      <input id="ln" placeholder="Ej: Los del fútbol 5" maxLength={40} value={name} onChange={e => setName(e.target.value)} />
      <label className="label" style={{ marginTop: 12 }}>Deporte</label>
      <Seg items={[['futbol', 'Fútbol'], ['basket', 'Básquet']]} value={sport} onChange={setSport} />
      <button className="btn" style={{ width: '100%', marginTop: 16 }} disabled={busy || !name.trim()} onClick={create}>{busy ? 'Creando…' : 'Crear liga'}</button>
    </Sheet>
  )
}

function Mini({ code }) {
  const o = decodeTeam(code || '')
  if (!o) return null
  const nm = x => (!x ? '—' : typeof x === 'string' ? x : x.n)
  return <div className="tiny muted" style={{ marginTop: 4, lineHeight: 1.4 }}>{(o.x || []).map(nm).map(short).join(' · ')}{o.d ? ` · DT ${short(nm(o.d))}` : ''}</div>
}

export function LeagueView({ id, onBack, onPlay }) {
  const { user } = useSession()
  const [l, setL] = useState(null)
  const [err, setErr] = useState(null)
  const load = () => api('leagues', { query: { id } }).then(setL).catch(e => setErr(e.message))
  useEffect(() => { load() }, [id, user?.id])
  const link = `${location.origin}/#l=${id}`

  async function join() {
    if (!requireLogin('Para sumarte a la liga entrá con tu cuenta.', `#l=${id}`)) return
    try { setL(await api('leagues', { method: 'POST', body: { action: 'join', id } })); track('league_join', {}); toast('¡Ya estás en la liga!') } catch (e) { toast(e.message) }
  }
  async function invite() {
    const msg = `Sumate a mi liga "${l.name}" en Equipazo: cada semana armamos el equipo del desafío y gana la mejor nota 👉`
    if (navigator.share) { try { await navigator.share({ title: 'Liga Equipazo', text: msg, url: link }); return } catch (e) { if (e?.name === 'AbortError') return } }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${msg} ${link}`)}`, '_blank')
  }
  async function leave() {
    if (!confirm('¿Salir de esta liga?')) return
    try { await api('leagues', { method: 'POST', body: { action: 'leave', id } }); onBack() } catch (e) { toast(e.message) }
  }

  if (err) return <><div className="top"><button className="icon" onClick={onBack} aria-label="Volver"><Icon name="back" stroke={2.4} /></button><h1>Liga</h1></div><div className="pad empty"><b>{err}</b></div></>
  if (!l) return <div className="pad empty" style={{ marginTop: 80 }}>Cargando la liga…</div>
  const ch = weekly()[l.sport]
  return (
    <>
      <div className="top"><button className="icon" onClick={onBack} aria-label="Volver"><Icon name="back" stroke={2.4} /></button><h1>{l.name}</h1></div>
      <div className="pad stack">
        <div className="hero">
          <span className="pill">{l.sport === 'basket' ? '🏀 Básquet' : '⚽ Fútbol'} · Fecha {l.week}</span>
          <h2>{ch.t}</h2>
          <p>{l.members} {l.members === 1 ? 'jugador' : 'jugadores'} · la fecha cierra el domingo a la noche</p>
          {!l.isMember && <button className="btn" onClick={join}>Sumarme a la liga</button>}
          {l.isMember && <button className="btn" onClick={() => onPlay(l, ch)}>{l.played ? 'Cambiar mi equipo de la fecha' : 'Jugar la fecha'}</button>}
        </div>
        {l.isMember && <button className="btn soft" onClick={invite}><Icon name="people" size={18} />Invitar amigos</button>}

        <div className="card">
          <div className="lc-title">Tabla general</div>
          {l.table.length === 0 && <div className="tiny muted">Todavía no hay nadie.</div>}
          {l.table.map((r, i) => (
            <div key={i} className={'ltrow' + (r.me ? ' me' : '')}>
              <span className={'rank r' + (i + 1)}>{i + 1}</span><b className="grow">{r.me ? `${r.name} (vos)` : r.name}</b>
              <span className="tiny muted">{r.played} {r.played === 1 ? 'fecha' : 'fechas'}</span><b className="pts">{r.points}</b>
            </div>
          ))}
          <p className="tiny muted" style={{ margin: '8px 0 0' }}>Cada fecha suma la nota de tu equipo (0 a 100).</p>
        </div>

        {l.weeks.map(w => (
          <div key={w.week} className="card">
            <div className="lc-title">Fecha {w.week}{w.current ? ' · en juego' : ''}</div>
            {w.current && !l.played && l.isMember && <p className="tiny muted" style={{ margin: '0 0 6px' }}>Los equipos se ven cuando mandes el tuyo.</p>}
            {w.teams.map((t, i) => (
              <div key={i} className={'ltteam' + (t.me ? ' me' : '')}>
                <div className="row"><b className="grow">{i + 1}. {t.me ? 'Vos' : t.name}</b><b className="pts">{t.score}</b></div>
                {t.code && <Mini code={t.code} />}
              </div>
            ))}
          </div>
        ))}
        {l.isMember && !l.isOwner && <button className="btn ghost sm" onClick={leave}>Salir de la liga</button>}
      </div>
    </>
  )
}
