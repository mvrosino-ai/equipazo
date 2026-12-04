// Login, cuenta, desafío 1 vs 1 y panel de métricas.
import { useEffect, useState } from 'react'
import { Sheet, Icon, toast, short } from './ui.jsx'
import { api, vkey, signInGoogle, signOut, track } from '../lib/api.js'
import { useSession, useFav, setFav } from '../lib/session.js'
import { decodeTeam } from '../lib/store.js'
import { FORMATIONS, ROLE_NAME, MODES } from '../lib/rules.js'

const G_LOGO = <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>

export function GoogleButton({ back, label = 'Entrar con Google' }) {
  const [busy, setBusy] = useState(false)
  return (
    <button className="btn google" disabled={busy} onClick={async () => { setBusy(true); try { await signInGoogle(back) } catch (e) { toast(e.message || 'No se pudo abrir el login'); setBusy(false) } }}>
      {G_LOGO}{busy ? 'Abriendo Google…' : label}
    </button>
  )
}

// Hoja de login que se abre cuando una acción necesita cuenta
export function LoginGate() {
  const [ask, setAsk] = useState(null)
  useEffect(() => {
    const f = e => setAsk(e.detail || {})
    window.addEventListener('equipazo:login', f)
    return () => window.removeEventListener('equipazo:login', f)
  }, [])
  if (!ask) return null
  return (
    <Sheet onClose={() => setAsk(null)}>
      <h2>Entrá a Equipazo</h2>
      <p className="sub" style={{ marginBottom: 18 }}>{ask.reason || 'Guardá tus equipos en la nube, desafiá a tus amigos y publicá en la comunidad.'}</p>
      <GoogleButton back={ask.back} />
      <p className="tiny muted" style={{ marginTop: 14, textAlign: 'center' }}>Solo usamos tu nombre para mostrarlo en tus desafíos y equipos publicados. <a href="/privacidad.html" target="_blank" rel="noreferrer">Privacidad</a> · <a href="/terminos.html" target="_blank" rel="noreferrer">Términos</a></p>
    </Sheet>
  )
}

export function Avatar({ user, size = 36 }) {
  const ini = (user?.name || '?').trim().charAt(0).toUpperCase()
  return user?.image
    ? <img src={user.image} alt="" referrerPolicy="no-referrer" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover' }} />
    : <span className="avatar" style={{ width: size, height: size, fontSize: size * .45 }}>{ini}</span>
}

export function AccountSheet({ onClose, onPanel }) {
  const { user, admin } = useSession()
  if (!user) return null
  return (
    <Sheet onClose={onClose}>
      <div className="row" style={{ gap: 14, marginBottom: 18 }}>
        <Avatar user={user} size={56} />
        <div className="grow"><h2 style={{ fontSize: 22 }}>{user.name}</h2><div className="small muted">{user.email}</div></div>
      </div>
      <div className="label">Tu deporte favorito</div>
      <FavPicker />
      <div className="card small" style={{ margin: '14px 0' }}>Tus equipos se guardan en tu cuenta y los ves desde cualquier celular o compu.</div>
      {admin && <button className="btn dark" style={{ width: '100%', marginBottom: 10 }} onClick={() => { onClose(); onPanel() }}>Panel de métricas</button>}
      <button className="btn ghost" style={{ width: '100%' }} onClick={async () => { await signOut(); location.reload() }}>Cerrar sesión</button>
    </Sheet>
  )
}

// ---------- Desafío 1 vs 1 ----------
const modeName = id => MODES.find(m => m.id === id)?.name || ''
function Lineup({ code, sport, label, highlight }) {
  const o = decodeTeam(code || '')
  if (!o) return null
  const slots = FORMATIONS[sport][o.f] || FORMATIONS[sport][Object.keys(FORMATIONS[sport])[0]]
  const nm = x => (!x ? '—' : typeof x === 'string' ? x : x.n)
  return (
    <div className={'lineup' + (highlight ? ' hl' : '')}>
      <div className="lu-h">{label}</div>
      {slots.map((s, i) => <div key={i} className="lu-r"><small>{(ROLE_NAME[s.role] || s.role).slice(0, 3).toUpperCase()}</small><span>{short(nm(o.x?.[i]))}</span></div>)}
      {o.d ? <div className="lu-r dt"><small>DT</small><span>{short(nm(o.d))}</span></div> : null}
    </div>
  )
}

function TeamCard({ c, t, rank, total, onVote, canVote }) {
  const [open, setOpen] = useState(c.teams.length <= 2 || t.mine)
  const voted = c.myVote === t.key
  return (
    <div className={'card gteam' + (voted ? ' voted' : '')}>
      <div className="row" style={{ gap: 10 }}>
        <span className={'rank r' + rank}>{rank}</span>
        <button className="grow" style={{ textAlign: 'left' }} onClick={() => setOpen(!open)}>
          <b style={{ fontFamily: 'var(--head)', fontSize: 16 }}>{t.mine ? 'Tu equipo' : t.name}{t.creator && !t.mine ? ' (desafió)' : ''}</b>
          <div className="tiny muted">{t.votes} {t.votes === 1 ? 'voto' : 'votos'}{total ? ` · ${Math.round((t.votes / total) * 100)}%` : ''} · {open ? 'ocultar' : 'ver equipo'}</div>
        </button>
        {!t.mine && !t.creator && <button className="icon flat" aria-label="Reportar" title="Reportar" onClick={() => report('entry', t.key)} style={{ fontSize: 15, opacity: .55 }}>🚩</button>}
        {canVote && !t.mine && <button className={'btn sm ' + (voted ? 'dark' : 'soft')} onClick={() => onVote(t.key)}>{voted ? '✓ Votado' : 'Votar'}</button>}
      </div>
      {total > 0 && <div className="bar" style={{ gridTemplateColumns: '1fr', marginTop: 8 }}><div className="meter"><i style={{ width: `${(t.votes / total) * 100}%` }} /></div></div>}
      {open && <div style={{ marginTop: 10 }}><Lineup code={t.code} sport={c.sport} label={t.mine ? 'Tu equipo' : t.name} /></div>}
    </div>
  )
}

export function ChallengeView({ id, onPlay, onBack, onHome }) {
  const [c, setC] = useState(null)
  const [err, setErr] = useState(null)
  const { user } = useSession()
  const load = () => api('challenges', { query: { id, vkey } }).then(setC).catch(e => setErr(e.message))
  useEffect(() => { load(); track('challenge_open', { id }) }, [id, user?.id])
  const link = `${location.origin}/d/${id}`

  async function vote(pick) {
    try { setC(await api('challenges', { method: 'POST', body: { action: 'vote', id, pick, vkey } })); track('challenge_vote', { id }); toast('¡Voto registrado!') } catch (e) { toast(e.message) }
  }
  async function watch() {
    try { setC(await api('challenges', { method: 'POST', body: { action: 'watch', id, vkey } })) } catch (e) { toast(e.message) }
  }
  async function invite() {
    const msg = c.isCreator ? `Te desafío en Equipazo: ${c.title}. Armá el tuyo sin ver el mío y comparamos. Si sos del grupo, juegan todos 👉` : `Sumate al desafío de Equipazo: ${c.title}. Armá el tuyo sin ver los demás y después votamos 👉`
    if (navigator.share) { try { await navigator.share({ title: 'Desafío Equipazo', text: msg, url: link }); return } catch (e) { if (e?.name === 'AbortError') return } }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${msg} ${link}`)}`, '_blank')
  }

  if (err) return <><div className="top"><button className="icon" onClick={onBack} aria-label="Volver"><Icon name="back" stroke={2.4} /></button><h1>Desafío</h1></div><div className="pad empty"><b>{err}</b>Puede que el link esté mal copiado.</div></>
  if (!c) return <div className="pad empty" style={{ marginTop: 80 }}>Cargando el desafío…</div>
  const rules = decodeTeam(c.rules) || {}
  const ranked = [...c.teams].sort((a, b) => b.votes - a.votes)
  const group = c.teams.length > 2

  return (
    <>
      <div className="top"><button className="icon" onClick={onBack} aria-label="Volver"><Icon name="back" stroke={2.4} /></button><h1>Desafío</h1></div>
      <div className="pad stack">
        <div className="hero">
          <span className="pill">{c.isCreator ? 'Tu desafío' : `${c.creator} te desafió`}</span>
          <h2>{c.title}</h2>
          <p>{[c.sport === 'basket' ? 'Básquet' : 'Fútbol', modeName(rules.m), rules.sc].filter(Boolean).join(' · ')} · {c.teams.length} {c.teams.length === 1 ? 'equipo' : 'equipos'}</p>
          {!c.isCreator && !c.mine && <button className="btn" onClick={() => onPlay(rules, c)}>Aceptar el desafío</button>}
          {(c.isCreator || c.mine) && <button className="btn" onClick={invite}>{c.isCreator ? 'Sumar más amigos o un grupo' : 'Invitar a más gente'}</button>}
        </div>

        {!c.revealed && <div className="card">
          <b style={{ fontFamily: 'var(--head)', fontSize: 17 }}>¿Cómo funciona?</b>
          <p className="small" style={{ margin: '6px 0 0' }}>Armás tu equipo con las mismas reglas, sin ver el de {c.creator} ni el de los demás. Cuando lo mandás se ven todos y cada uno vota el mejor (no vale votarse). Puede ser mano a mano o todo un grupo de WhatsApp.</p>
          <button className="btn ghost sm" style={{ marginTop: 12 }} onClick={watch}>Solo quiero ver y votar</button>
        </div>}

        {c.revealed && c.answers === 0 && <div className="invite"><b>Todavía nadie aceptó</b>Mandá el link a un amigo o a un grupo de WhatsApp: juegan todos contra todos.</div>}
        {c.revealed && c.answers > 0 && <>
          <h3 className="h3" style={{ margin: '6px 0 0' }}>{group ? 'Ranking del grupo' : 'Mano a mano'}</h3>
          <p className="tiny muted" style={{ margin: 0, fontWeight: 700 }}>{c.myVote ? 'Podés cambiar tu voto cuando quieras.' : 'Votá el equipo que te parece mejor.'} {c.totalVotes} {c.totalVotes === 1 ? 'voto' : 'votos'} en total.</p>
          {ranked.map((t, i) => <TeamCard key={t.key} c={c} t={t} rank={i + 1} total={c.totalVotes} onVote={vote} canVote />)}
        </>}

        <button className="btn soft" onClick={onHome}>Armar mi propio desafío</button>
      </div>
    </>
  )
}

// Hoja para mandar el equipo de un desafío (pide nombre si no hay cuenta)
export function SubmitChallenge({ challenge, onSend, onClose }) {
  const { user } = useSession()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => { setBusy(true); await onSend(user ? user.name : name.trim()); setBusy(false) }
  return (
    <Sheet onClose={onClose}>
      <h2>Mandá tu equipo</h2>
      <p className="sub" style={{ marginBottom: 16 }}>Cuando lo mandes vas a ver el de {challenge.creator} y se abre la votación.</p>
      {user ? <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={send}>{busy ? 'Enviando…' : `Enviar como ${user.name.split(' ')[0]}`}</button> : <>
        <label className="label" htmlFor="nm">Tu nombre</label>
        <input id="nm" placeholder="Ej: Tincho" maxLength={24} value={name} onChange={e => setName(e.target.value)} />
        <button className="btn" style={{ width: '100%', marginTop: 12 }} disabled={busy || !name.trim()} onClick={send}>{busy ? 'Enviando…' : 'Enviar mi equipo'}</button>
        <p className="tiny muted" style={{ textAlign: 'center', margin: '14px 0 10px' }}>o entrá con tu cuenta para guardarlo y desafiar vos también</p>
        <GoogleButton back={`#c=${challenge.id}`} label="Entrar con Google" />
      </>}
    </Sheet>
  )
}

// ---------- Panel de métricas (solo admin) ----------
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
function Bars({ rows, label = 'k' }) {
  const max = Math.max(1, ...rows.map(r => r.n))
  if (!rows.length) return <div className="tiny muted">Sin datos todavía</div>
  return rows.map(r => <div key={r[label] || '—'} className="bar"><span>{r[label] || '—'}</span><div className="meter"><i style={{ width: `${(r.n / max) * 100}%` }} /></div><b>{r.n}</b></div>)
}
const EVN = { share_png: 'Imagen descargada', share_x: 'Compartido en X', share_wa: 'Compartido en WhatsApp', share_link: 'Link copiado', challenge_create: 'Desafíos creados', challenge_enter: 'Desafíos aceptados', challenge_vote: 'Votos', publish: 'Publicados', like: 'Likes' }
const MODE_N = { seleccion: 'Selección', club: 'Mi club', libre: 'Libre', epoca: 'Por época', presupuesto: 'Presupuesto' }

function Reports({ rows }) {
  const [list, setList] = useState(rows)
  async function act(r, action) {
    try { await api('community', { method: 'POST', body: { action, kind: r.kind, id: r.target } }); setList(list.map(x => (x === r ? { ...x, hidden: action === 'hide' } : x)).filter(x => !(action === 'unhide' && x === r))) } catch (e) { toast(e.message) }
  }
  return (
    <div className="card"><div className="lc-title">Reportes</div>
      {list.length === 0 && <div className="tiny muted">Sin reportes. 🙌</div>}
      {list.map(r => (
        <div key={r.kind + r.target} className="row" style={{ gap: 8, padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
          <div className="grow small"><b>{r.name || '(borrado)'}</b><div className="tiny muted">{r.kind === 'team' ? 'Equipo publicado' : 'Respuesta a desafío'} · {r.n} {r.n === 1 ? 'reporte' : 'reportes'}{r.hidden ? ' · oculto' : ''}</div></div>
          {r.hidden ? <button className="btn sm soft" onClick={() => act(r, 'unhide')}>Restaurar</button> : <button className="btn sm dark" onClick={() => act(r, 'hide')}>Ocultar</button>}
        </div>
      ))}
    </div>
  )
}

export function Panel({ onBack }) {
  const [days, setDays] = useState(7)
  const [d, setD] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => { setD(null); api('stats', { query: { days } }).then(setD).catch(e => setErr(e.message)) }, [days])
  const f = d?.funnel || {}
  return (
    <>
      <div className="top"><button className="icon" onClick={onBack} aria-label="Volver"><Icon name="back" stroke={2.4} /></button><h1>Métricas</h1></div>
      <div className="pad stack">
        <div className="seg">{[[1, 'Hoy'], [7, '7 días'], [30, '30 días']].map(([v, l]) => <button key={v} className={days === v ? 'on' : ''} onClick={() => setDays(v)}>{l}</button>)}</div>
        {err && <div className="empty"><b>{err}</b></div>}
        {!d && !err && <div className="empty">Cargando…</div>}
        {d && <>
          <div className="stats">
            <div><b>{f.visit || 0}</b><span>visitantes</span></div>
            <div><b>{f.complete || 0}</b><span>armaron equipo</span></div>
            <div><b>{f.share || 0}</b><span>compartieron</span></div>
          </div>
          <div className="card">
            <div className="lc-title">Embudo</div>
            {[['Entraron', f.visit], ['Empezaron un equipo', f.start], ['Completaron los titulares', f.complete], ['Compartieron o desafiaron', f.share], ['Crearon un desafío', f.challenge], ['Entraron con Google', f.login]].map(([l, n]) =>
              <div key={l} className="bar"><span>{l}</span><div className="meter"><i style={{ width: `${pct(n || 0, f.visit || 1)}%` }} /></div><b>{n || 0} · {pct(n || 0, f.visit)}%</b></div>)}
          </div>
          <div className="card">
            <div className="lc-title">Vuelven la semana siguiente</div>
            <p className="small" style={{ margin: 0 }}>{d.retention.cohort ? <><b>{pct(d.retention.back, d.retention.cohort)}%</b> de los que entraron por primera vez hace 1–2 semanas volvieron esta semana ({d.retention.back} de {d.retention.cohort}).</> : 'Se calcula a partir de la segunda semana.'}</p>
          </div>
          <div className="card"><div className="lc-title">Por día (últimos 14)</div>
            <div className="daily"><span>Día</span><span>Visitas</span><span>Equipos</span><span>Compart.</span>{d.daily.map(r => [<span key={r.day + 'd'}>{r.day}</span>, <b key={r.day + 'v'}>{r.visitors}</b>, <b key={r.day + 't'}>{r.teams}</b>, <b key={r.day + 's'}>{r.shares}</b>])}</div>
          </div>
          <div className="card"><div className="lc-title">De dónde vienen</div><Bars rows={d.refs} /></div>
          <div className="card"><div className="lc-title">Compartidos y comunidad</div><Bars rows={d.shares.map(r => ({ k: EVN[r.name] || r.name, n: r.n }))} /></div>
          <div className="card"><div className="lc-title">Deporte y modo</div><Bars rows={d.sports.map(r => ({ k: r.k === 'basket' ? 'Básquet' : 'Fútbol', n: r.n }))} /><div style={{ height: 10 }} /><Bars rows={d.modes.map(r => ({ k: MODE_N[r.k] || r.k, n: r.n }))} /></div>
          <div className="card"><div className="lc-title">Jugadores más elegidos</div><Bars rows={d.players} /></div>
          <div className="card"><div className="lc-title">Clubes más armados</div><Bars rows={d.clubs} /></div>
          <div className="card small">
            <div className="lc-title">Totales</div>
            Cuentas: <b>{d.users}</b> · Equipos en la nube: <b>{d.totals.cloud_teams}</b> · Publicados: <b>{d.totals.published}</b><br />
            Desafíos: <b>{d.totals.challenges}</b> · Respuestas: <b>{d.totals.entries}</b> · Votos: <b>{d.totals.votes}</b>
          </div>
          {d.tech && <div className="card"><div className="lc-title">Dispositivos y ubicación</div>
            <Bars rows={d.tech.devices} /><div style={{ height: 10 }} /><Bars rows={d.tech.oss} /><div style={{ height: 10 }} /><Bars rows={d.tech.browsers} />
            <div className="lc-title" style={{ marginTop: 14 }}>Provincias (Argentina)</div><Bars rows={d.tech.regions} />
            <div className="lc-title" style={{ marginTop: 14 }}>Ciudades</div><Bars rows={d.tech.cities} />
            <div className="lc-title" style={{ marginTop: 14 }}>Países</div><Bars rows={d.tech.countries} />
            <p className="tiny muted" style={{ margin: '8px 0 0' }}>Ubicación aproximada según la conexión. Visitantes únicos.</p></div>}
          {d.profile && <div className="card"><div className="lc-title">Encuesta · {d.profile.answered} de {d.profile.total} respondieron · {d.profile.emailOk} aceptan mails</div>
            <Bars rows={d.profile.sport.map(r => ({ k: r.k === 'basket' ? 'Básquet' : r.k === 'futbol' ? 'Fútbol' : r.k, n: r.n }))} /><div style={{ height: 10 }} />
            <Bars rows={d.profile.age} /><div style={{ height: 10 }} /><Bars rows={d.profile.club} /></div>}
          <Reports rows={d.reports || []} />
          <p className="tiny muted" style={{ textAlign: 'center' }}>Las visitas por fuente de tráfico detalladas también están en Vercel → Analytics.</p>
        </>}
      </div>
    </>
  )
}

export function FavPicker() {
  const fav = useFav()
  return (
    <div className="grid2">
      {[['futbol', '⚽ Fútbol'], ['basket', '🏀 Básquet']].map(([v, l]) => <button key={v} className={'btn sm ' + (fav === v ? 'dark' : 'soft')} onClick={() => { setFav(v); toast(`Listo: te mostramos más ${v === 'basket' ? 'básquet' : 'fútbol'}`) }}>{l}</button>)}
    </div>
  )
}

// Mini encuesta (opcional) la primera vez que alguien entra con Google
export function SurveyGate() {
  const [d, setD] = useState(null)
  const [f, setF] = useState({ sport: '', club: '', province: '', age: '', email_ok: false })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const h = e => { setD(e.detail); setF(x => ({ ...x, sport: localStorage.getItem('equipazo:fav') || '' })) }
    window.addEventListener('equipazo:survey', h)
    return () => window.removeEventListener('equipazo:survey', h)
  }, [])
  if (!d) return null
  const minor = f.age === 'menor'
  async function save(skip) {
    setBusy(true)
    try {
      await api('profile', { method: 'POST', body: skip ? { skip: true } : f })
      if (!skip && f.sport && !minor) { try { localStorage.setItem('equipazo:fav', f.sport) } catch {} }
      track('survey', { skip: !!skip, age: skip ? '' : f.age })
      if (!skip) toast('¡Gracias! Ya está todo listo')
    } catch {}
    setD(null)
  }
  const AGE_L = { menor: 'Menos de 18', '18-24': '18 a 24', '25-34': '25 a 34', '35-44': '35 a 44', '45+': '45 o más' }
  return (
    <Sheet onClose={() => save(true)}>
      <h2>¡Bienvenido/a! 👋</h2>
      <p className="sub" style={{ marginBottom: 14 }}>Dos preguntas rápidas para mostrarte lo que más te gusta. Podés saltearlas.</p>
      <label className="label">Tu edad</label>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        {d.ages.map(a => <button key={a} className={'chip' + (f.age === a ? ' on' : '')} onClick={() => setF({ ...f, age: a })}>{AGE_L[a]}</button>)}
      </div>
      {minor ? <div className="card small" style={{ marginBottom: 14 }}>¡Bienvenido/a! Como sos menor, no te pedimos más datos. Usá Equipazo con permiso de un adulto.</div> : <>
        <label className="label">Deporte favorito</label>
        <div className="grid2" style={{ marginBottom: 14 }}>
          {[['futbol', '⚽ Fútbol'], ['basket', '🏀 Básquet']].map(([v, l]) => <button key={v} className={'btn sm ' + (f.sport === v ? 'dark' : 'soft')} onClick={() => setF({ ...f, sport: v })}>{l}</button>)}
        </div>
        <label className="label" htmlFor="sclub">Tu club (opcional)</label>
        <input id="sclub" placeholder="Ej: Boca, Independiente de Pico…" maxLength={60} value={f.club} onChange={e => setF({ ...f, club: e.target.value })} style={{ marginBottom: 14 }} />
        <label className="row small" style={{ gap: 10, alignItems: 'flex-start', marginBottom: 16, fontWeight: 600 }}>
          <input type="checkbox" checked={f.email_ok} onChange={e => setF({ ...f, email_ok: e.target.checked })} style={{ width: 20, height: 20, flexShrink: 0 }} />
          <span>Quiero recibir por mail el desafío nuevo de cada semana (lo podés cancelar cuando quieras).</span>
        </label>
      </>}
      <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={() => save(false)}>Listo</button>
      <button className="btn ghost sm" style={{ width: '100%', marginTop: 10 }} disabled={busy} onClick={() => save(true)}>Saltear</button>
    </Sheet>
  )
}

export async function report(kind, id) {
  if (!confirm('¿Reportar este contenido como ofensivo o inapropiado?')) return
  try { await api('community', { method: 'POST', body: { action: 'report', kind, id, vkey } }); toast('Gracias, lo vamos a revisar') } catch (e) { toast(e.message) }
}

// Mis desafíos: los que mandé y los que acepté, con respuestas nuevas
export function MyChallenges({ onOpen }) {
  const { user } = useSession()
  const [list, setList] = useState(null)
  useEffect(() => { api('challenges', { query: { mine: 1, vkey } }).then(r => setList(r.challenges)).catch(() => setList([])) }, [user?.id])
  const seen = id => { try { return Number(localStorage.getItem('equipazo:seen:' + id) || 0) } catch { return 0 } }
  if (list === null) return <div className="empty">Cargando…</div>
  if (!list.length) return <div className="invite"><b>Todavía no hay desafíos</b>Armá un equipo, tocá “Compartir” y después “Desafiar”. Acá vas a ver quién aceptó y los equipos de cada uno.</div>
  return list.map(c => {
    const fresh = c.mine && c.answers > seen(c.id)
    return (
      <button key={c.id} className="card row chal" onClick={() => { try { localStorage.setItem('equipazo:seen:' + c.id, String(c.answers)) } catch {} onOpen(c.id) }}>
        <span className="chal-ic">{c.sport === 'basket' ? '🏀' : '⚽'}</span>
        <div className="grow" style={{ textAlign: 'left', minWidth: 0 }}>
          <b>{c.title}</b>
          <div className="small muted">{c.mine ? 'Tu desafío' : `Desafío de ${c.creator}`} · {c.answers} {c.answers === 1 ? 'respuesta' : 'respuestas'} · {c.votes} {c.votes === 1 ? 'voto' : 'votos'}</div>
        </div>
        {fresh ? <span className="badge">Nuevo</span> : <span style={{ fontSize: 22, color: 'var(--muted)' }}>›</span>}
      </button>
    )
  })
}
