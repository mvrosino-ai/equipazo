import { useEffect, useMemo, useState } from 'react'
import { SPORTS, MODES, weekly, BUDGET, FORMATIONS, activeEvents } from './lib/rules.js'
import { loadPlayers, stopListening, loadClubs, loadMeta, countries, ERAS, eraLabel, norm } from './lib/data.js'
import { store, decodeTeam, encodeTeam } from './lib/store.js'
import { api, vkey, track, hasAuth } from './lib/api.js'
import { initSession, useSession, deleteCloud, requireLogin, useFav, getFav } from './lib/session.js'
import { LoginGate, SurveyGate, AccountSheet, Avatar, ChallengeView, SubmitChallenge, Panel, FavPicker, report, MyChallenges } from './components/Social.jsx'
import Builder, { newTeam } from './components/Builder.jsx'
import Daily from './components/Daily.jsx'
import { LeaguesList, LeagueView } from './components/Leagues.jsx'
import { teamSubtitle } from './components/ShareSheet.jsx'
import { Logo, Toaster, Sheet, toast, Icon, Seg } from './components/ui.jsx'

const CONTACT = import.meta.env.VITE_CONTACT_EMAIL || 'hola@equipazo.dev.ar'
const X = import.meta.env.VITE_X_HANDLE || 'equipazoapp'
const IG = import.meta.env.VITE_IG_HANDLE || 'equipazo.app'


function visitRef() {
  const u = new URLSearchParams(location.search)
  let ref = u.get('utm_source') || u.get('ref') || ''
  if (!ref && document.referrer) { try { const h = new URL(document.referrer).hostname.replace(/^www\./, ''); if (h !== location.hostname) ref = h } catch {} }
  return ref || (location.hash.match(/^#[tdc]=/) || location.pathname.startsWith('/d/') ? 'link' : 'directo')
}

export default function App() {
  const [tab, setTab] = useState('home')
  const [team, setTeam] = useState(null)
  const [setup, setSetup] = useState(null)
  const [chal, setChal] = useState(null) // id de desafío abierto
  const [submit, setSubmit] = useState(null) // equipo listo para mandar al desafío
  const [acct, setAcct] = useState(false)
  const [panel, setPanel] = useState(false)
  const [view, setView] = useState(null) // 'daily' | { league: id }
  const [theme, setTheme] = useState(() => (localStorage.getItem('equipazo:theme') === 'oscuro' ? 'oscuro' : ''))
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('equipazo:theme', theme) }, [theme])

  useEffect(() => {
    if (!sessionStorage.getItem('equipazo:visit')) { sessionStorage.setItem('equipazo:visit', '1'); track('visit', { ref: visitRef(), path: location.pathname }) }
    initSession()
    // volver a donde estaba antes del login con Google
    let back = null
    try { back = sessionStorage.getItem('equipazo:after-login'); sessionStorage.removeItem('equipazo:after-login') } catch {}
    if (back?.startsWith('team:')) { const t = store.teams().find(x => x.id === back.slice(5)); if (t) { setTeam(t); toast('¡Listo! Ya podés compartir') } }
    else if (back?.startsWith('#') && !location.hash) location.hash = back
    openHash()
    const f = () => openHash()
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  function openHash() { // links: #c= desafío 1 vs 1, #t= equipo, #d= desafío viejo, #panel
    if (location.hash === '#panel') { history.replaceState(null, '', '/'); return setPanel(true) }
    if (location.hash === '#diario') { history.replaceState(null, '', '/'); setTeam(null); return setView('daily') }
    const lg = location.hash.match(/^#l=([\w-]+)/)
    if (lg) { history.replaceState(null, '', '/'); setTeam(null); return setView({ league: lg[1] }) }
    const c = location.hash.match(/^#c=([\w-]+)/)
    if (c) { history.replaceState(null, '', '/'); setTeam(null); return setChal(c[1]) }
    const m = location.hash.match(/^#([td])=(.+)/)
    if (!m) return
    const o = decodeTeam(m[2])
    history.replaceState(null, '', '/')
    if (!o || !['futbol', 'basket'].includes(o.s)) return toast('Link inválido')
    const base = newTeam({ sport: o.s, g: o.g, mode: o.m, scope: o.sc, name: o.n })
    setTeam(m[1] === 't' ? { ...base, _resolve: true, _raw: o } : { ...base, formation: FORMATIONS[o.s]?.[o.f] ? o.f : base.formation })
    if (m[1] === 'd') toast('¡Te desafiaron! Armá tu versión')
  }

  async function submitTeam(t, sc) {
    if (team._league) {
      try {
        await api('leagues', { method: 'POST', body: { action: 'play', id: team._league.id, code: encodeTeam(t), score: sc?.total || 0 } })
        track('league_play', { sport: t.sport })
        store.saveTeam({ ...t, _league: undefined, name: `${team._league.name} · fecha`, updated: Date.now() })
        const id = team._league.id; setTeam(null); setView({ league: id }); toast(`¡Sumaste ${sc?.total || 0} puntos!`)
      } catch (e) { toast(e.message || 'No se pudo enviar') }
      return
    }
    setSubmit({ t, c: team._challenge })
  }

  async function sendChallenge(name) {
    const { t, c } = submit
    try {
      await api('challenges', { method: 'POST', body: { action: 'enter', id: c.id, vkey, name, code: encodeTeam(t) } })
      track('challenge_enter', { sport: t.sport })
      store.saveTeam({ ...t, name: `Desafío de ${c.creator}`, _challenge: undefined, updated: Date.now() })
      setSubmit(null); setTeam(null); setChal(c.id); toast('¡Enviado! Ahora votá')
    } catch (e) { toast(e.message || 'No se pudo enviar') }
  }

  const start = cfg => { setSetup(null); setTeam(newTeam(cfg)) }
  const shell = x => <div className="app">{x}<LoginGate /><SurveyGate /><Toaster /></div>

  if (team) return shell(<div style={{ paddingBottom: 30 }}>
    <Builder key={team.id} initial={team} onBack={() => { setTeam(null); if (team._challenge) setChal(team._challenge.id); else if (team._league) setView({ league: team._league.id }); else setTab('teams') }} onSubmitChallenge={submitTeam} />
    {submit && <SubmitChallenge challenge={submit.c} onSend={sendChallenge} onClose={() => setSubmit(null)} />}
  </div>)
  if (panel) return shell(<Panel onBack={() => setPanel(false)} />)
  if (view === 'daily') return shell(<Daily onBack={() => setView(null)} />)
  if (view?.league) return shell(<LeagueView id={view.league} onBack={() => { setView(null); setTab('community') }}
    onPlay={(l, ch) => setTeam({ ...newTeam({ sport: l.sport, mode: ch.m === 'club' ? 'libre' : ch.m, scope: ch.m === 'club' ? '' : ch.sc, name: `${l.name} · fecha ${l.week}` }), _league: { id: l.id, name: l.name } })} />)
  if (chal) return shell(<ChallengeView id={chal} onBack={() => setChal(null)} onHome={() => { setChal(null); setTab('home') }}
    onPlay={(r, c) => setTeam({ ...newTeam({ sport: c.sport, g: r.g, mode: r.m, scope: r.sc, name: 'Mi respuesta' }), ...(FORMATIONS[c.sport]?.[r.f] ? { formation: r.f } : {}), _challenge: { id: c.id, creator: c.creator } })} />)

  return shell(<>
    {tab === 'home' && <Home onSetup={setSetup} onStart={start} onAccount={() => setAcct(true)} onDaily={() => setView('daily')} onLeagues={() => setTab('community')} />}
    {tab === 'teams' && <Teams onOpen={t => setTeam(t)} onNew={() => setSetup({})} onChallenge={id => setChal(id)} />}
    {tab === 'clubs' && <Clubs onStart={start} />}
    {tab === 'community' && <Community onLeague={id => setView({ league: id })} onOpen={o => setTeam({ ...newTeam({ sport: o.s, g: o.g, mode: o.m, scope: o.sc, name: o.n }), _resolve: true, _raw: o })} />}
    {tab === 'info' && <Info theme={theme} setTheme={setTheme} onPanel={() => setPanel(true)} />}
    {setup && <Setup init={setup} onClose={() => setSetup(null)} onStart={start} />}
    {acct && <AccountSheet onClose={() => setAcct(false)} onPanel={() => setPanel(true)} />}
    <nav className="nav"><div>
      {[['home', 'home', 'Inicio'], ['teams', 'shirt', 'Mis equipos'], ['clubs', 'shield', 'Clubes'], ['community', 'people', 'Comunidad'], ['info', 'info', 'Info']].map(([id, ic, l]) =>
        <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}><span className="ni"><Icon name={ic} size={tab === id ? 18 : 21} stroke={tab === id ? 2.2 : 2} /></span>{l}</button>)}
    </div></nav>
  </>)
}

function AccountButton({ onAccount }) {
  const { user } = useSession()
  if (!hasAuth || user === undefined) return <span className="hello">¡Hola, DT!</span>
  if (!user) return <button className="btn sm soft" onClick={() => requireLogin()}>Entrar</button>
  return <button className="acct" onClick={onAccount} aria-label="Mi cuenta"><span>{user.name.split(' ')[0]}</span><Avatar user={user} size={34} /></button>
}

const CH_DESC = {
  futbol: { seleccion: '¿Quién va al arco? ¿Quién es tu 10? Armalo y desafiá a tus amigos.', club: 'Los mejores de la historia de tu club, en una sola cancha.', epoca: 'Solo vale una década. ¿Cuál fue la mejor?', libre: 'Sin límites de país ni época. El mejor de todos los tiempos.', presupuesto: 'Cada jugador cuesta. Armá el mejor 11 sin pasarte.' },
  basket: { seleccion: 'Cinco titulares, banco y DT. ¿Te animás a superar a los originales?', presupuesto: 'Cada jugador cuesta. Armá el mejor quinteto sin pasarte.', libre: 'Cualquier jugador de cualquier liga. Tu quinteto soñado.', club: 'La historia de tu club de básquet en un quinteto.', epoca: 'Solo vale una década. ¿Qué quinteto armás?' },
}
const STEP_C = [['var(--red-soft)', 'var(--red-dark)'], ['var(--green-soft)', 'var(--green-ink)'], ['var(--gold-soft)', 'var(--gold-ink)']]

function Home({ onSetup, onStart, onAccount, onDaily, onLeagues }) {
  const events = activeEvents()
  const w = weekly()
  const fav = useFav()
  const order = fav === 'basket' ? [w.basket, w.futbol] : [w.futbol, w.basket]
  const sports = SPORTS.filter(s => s.live).sort((a, b) => (b.id === fav) - (a.id === fav))
  const [meta, setMeta] = useState(null)
  useEffect(() => { loadMeta().then(setMeta) }, [])
  const total = meta ? meta.counts.futbol + meta.counts.basket : null
  const n = v => v.toLocaleString('es-AR')
  return (
    <>
      <div className="top"><h1><Logo />Equipazo</h1><AccountButton onAccount={onAccount} /></div>
      <div className="pad stack" style={{ paddingTop: 6 }}>
        {!fav && <div className="card favask">
          <b>¿Qué te gusta más?</b><span>Te mostramos primero los desafíos y equipos de tu deporte. Lo cambiás cuando quieras.</span>
          <FavPicker />
        </div>}
        <div className="weekly">
          {order.map(c => (
            <div key={c.s} className={'hero wk ' + c.s}>
              <span className="pill">{c.s === 'basket' ? '🏀 Básquet' : '⚽ Fútbol'} · Semana #{w.week}</span>
              <h2>{c.t}</h2>
              <p>{CH_DESC[c.s]?.[c.m] || 'Armalo, compartilo y desafiá a tus amigos.'}</p>
              <button className="btn" onClick={() => (c.m === 'club' ? onSetup({ sport: c.s, mode: 'club' }) : onStart({ sport: c.s, mode: c.m, scope: c.sc, week: w.week }))}>Jugar</button>
            </div>
          ))}
        </div>
        <p className="tiny muted" style={{ textAlign: 'center', margin: '-4px 0 0', fontWeight: 700 }}>Los desafíos cambian cada lunes · deslizá para ver los dos</p>
        {events.map(e => (
          <div key={e.id} className="card evento">
            <span className="pill">⭐ Evento especial · {e.s === 'basket' ? 'Básquet' : 'Fútbol'}</span>
            <b>{e.t}</b><span>{e.d}</span>
            <button className="btn sm" onClick={() => onStart({ sport: e.s, mode: e.m, scope: e.sc, name: e.t })}>Jugar el evento</button>
          </div>
        ))}
        <div className="grid2">
          <button className="card quick" onClick={onDaily}><span>🕵️</span><b>Jugador del día</b><small>Adiviná en 6 intentos</small></button>
          <button className="card quick" onClick={onLeagues}><span>🏆</span><b>Ligas de amigos</b><small>Competí cada semana</small></button>
        </div>
        <div style={{ marginTop: 22 }}>
          <h3 className="h3">¿Qué armamos hoy?</h3>
          <div className="grid2">
            {sports.map(s => (
              <button key={s.id} className="sport" onClick={() => onSetup({ sport: s.id })}>
                <div className={'art ' + s.id} />
                <div className="body"><b>{s.name}</b><span>{meta ? `${n(meta.counts[s.id])} jugadores` : 'Cargando…'}</span></div>
              </button>
            ))}
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {SPORTS.filter(s => !s.live).map(s => <button key={s.id} className="chip soon" onClick={() => toast(`${s.name} llega pronto`)}>{s.name} · pronto</button>)}
          </div>
        </div>
        <div style={{ marginTop: 22 }}>
          <h3 className="h3">Así se juega</h3>
          <div className="stack" style={{ gap: 10 }}>
            {[[<><b>Elegí el modo:</b> selección, tu club, libre, una época o con presupuesto.</>], [<><b>Tocá un lugar</b> en la cancha y elegí al jugador. Sumá suplentes y DT.</>], [<><b>Desafiá a un amigo:</b> arma el suyo sin ver el tuyo y los demás votan.</>]].map(([t], i) => (
              <div key={i} className="step"><span style={{ background: STEP_C[i][0], color: STEP_C[i][1] }}>{i + 1}</span><span>{t}</span></div>
            ))}
          </div>
        </div>
        {total && <p className="tiny muted" style={{ textAlign: 'center', fontWeight: 600 }}>{n(total)} jugadores · {n(meta.clubs)} clubes · actualizado {meta.updated}</p>}
      </div>
    </>
  )
}

function Setup({ init, onClose, onStart }) {
  const [sport, setSport] = useState(init.sport || getFav() || 'futbol')
  const [g, setG] = useState('M')
  const [mode, setMode] = useState(init.mode || 'seleccion')
  const [scope, setScope] = useState('')
  const [q, setQ] = useState('')
  const [list, setList] = useState([])
  useEffect(() => {
    let live = true
    setScope(''); setList([]); setQ('')
    if (mode === 'seleccion') {
      const fill = all => live && setList(countries(all.filter(p => p.g === g)).map(([c, n]) => ({ v: c, l: c, s: `${n} jugadores` })))
      loadPlayers(sport, fill).then(fill)
      return () => { live = false; stopListening(sport, fill) }
    }
    if (mode === 'club') loadClubs().then(cs => live && setList(cs.filter(c => c.sport === sport && (c.g === g || g === 'M')).sort((a, b) => (a.country === 'Argentina' ? 0 : 1) - (b.country === 'Argentina' ? 0 : 1) || a.level - b.level)
      .map(c => ({ v: c.sc, l: c.full, s: c.league || c.country })).filter((o, i, a) => a.findIndex(x => x.v === o.v && x.l === o.l) === i)))
    else if (mode === 'epoca') setList([...ERAS].reverse().map(e => ({ v: e, l: eraLabel(e) })))
    return () => { live = false }
  }, [sport, g, mode])
  const k = norm(q)
  const shown = list.filter(o => !k || norm(o.l).includes(k)).slice(0, 60)
  const needs = ['seleccion', 'club', 'epoca'].includes(mode)
  const MI = { seleccion: ['flag', 'red'], club: ['shield', 'green'], libre: ['globe', 'blue'], epoca: ['clock', 'violet'], presupuesto: ['coin', 'gold'] }
  return (
    <Sheet onClose={onClose}>
      <h2>Armemos tu equipo</h2>
      <p className="sub">Cuatro decisiones y salís a la cancha.</p>
      <div className="label" style={{ paddingTop: 16 }}>Deporte</div>
      <div className="grid2" style={{ gap: 10 }}>{SPORTS.filter(s => s.live).map(s => <button key={s.id} className={'tile row' + (sport === s.id ? ' on' : '')} onClick={() => setSport(s.id)}><span className={'art ' + s.id} style={{ width: 34, height: 34 }} />{s.name}</button>)}</div>
      <div className="label" style={{ paddingTop: 16 }}>Rama</div>
      <Seg items={[['M', 'Masculino'], ['F', 'Femenino']]} value={g} onChange={setG} />
      <div className="label" style={{ paddingTop: 16 }}>Modo de juego</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{MODES.map(m => (
        <button key={m.id} className={'tile opt' + (mode === m.id ? ' on' : '')} style={{ padding: '10px 12px' }} onClick={() => setMode(m.id)}>
          <span className={'mi ' + MI[m.id][1]}><Icon name={MI[m.id][0]} /></span>
          <span className="grow"><b>{m.name}</b><span>{m.id === 'presupuesto' ? `${BUDGET[sport]} pts para todo el plantel. ¿Te alcanza?` : m.desc}</span></span>
          {mode === m.id && <span className="ok">✓</span>}
        </button>))}
      </div>
      {needs && <>
        <div className="label" style={{ paddingTop: 16 }}>{mode === 'seleccion' ? 'País' : mode === 'club' ? 'Club' : 'Época'}</div>
        {mode !== 'epoca' && <input placeholder={mode === 'club' ? 'Buscá tu club (ej: Ferro, Atenas, Boca)' : 'Buscá un país'} value={q} onChange={e => setQ(e.target.value)} />}
        <div key={k} className="plain" style={{ maxHeight: 240, overflowY: 'auto', marginTop: 6 }}>
          {shown.length === 0 && <p className="small muted" style={{ padding: '10px 2px' }}>No encontramos “{q}”. Probá con otra palabra o sugerí el club desde Clubes.</p>}
          {shown.map(o => <button key={o.v + '|' + o.l} className="pl" style={{ width: '100%', textAlign: 'left' }} onClick={() => setScope(o.v)}>
            <span className="grow"><b>{o.l}</b>{o.s && <span>{o.s}</span>}</span>{scope === o.v && <span className="ok">✓</span>}
          </button>)}
        </div>
      </>}
      <button className="btn" style={{ width: '100%', marginTop: 18 }} disabled={needs && !scope} onClick={() => onStart({ sport, g, mode, scope })}>{needs && !scope ? `Elegí ${mode === 'seleccion' ? 'un país' : mode === 'club' ? 'un club' : 'una época'}` : '¡A la cancha!'}</button>
    </Sheet>
  )
}

function Teams({ onOpen, onNew, onChallenge }) {
  const { user } = useSession()
  const [part, setPart] = useState('teams')
  const [list, setList] = useState(store.teams())
  const [cloud, setCloud] = useState(store.cloud())
  useEffect(() => { // trae los equipos de la cuenta (de otros dispositivos)
    if (!user) return
    api('teams').then(r => { store.setCloud(r.teams); setCloud(r.teams) }).catch(() => {})
  }, [user?.id])
  const localIds = new Set(list.map(t => t.id))
  const remote = cloud.filter(t => !localIds.has(t.id)).map(t => { const o = decodeTeam(t.code); return o && { id: t.id, o, name: t.name, sport: t.sport } }).filter(Boolean)
  const del = async id => { if (!confirm('¿Borrar este equipo?')) return; store.deleteTeam(id); await deleteCloud(id); setList(store.teams()); setCloud(cloud.filter(t => t.id !== id)); store.setCloud(cloud.filter(t => t.id !== id)) }
  return (
    <>
      <div className="top"><h1>Mis equipos</h1><button className="btn sm" onClick={onNew}>+ Nuevo</button></div>
      <div className="pad" style={{ marginBottom: 12 }}><Seg items={[['teams', 'Equipos'], ['chal', 'Desafíos']]} value={part} onChange={setPart} /></div>
      {part === 'chal' ? <div className="pad stack"><MyChallenges onOpen={onChallenge} /></div> : <>
      <p className="pad small muted" style={{ margin: '0 0 14px', fontWeight: 600 }}>
        {user ? 'Se guardan en tu cuenta: los ves desde cualquier celular o compu.' : <>Se guardan en este teléfono. {hasAuth && <button className="linkbtn" onClick={() => requireLogin('Entrá para guardar tus equipos en tu cuenta y verlos desde cualquier lado.')}>Entrá con Google</button>} para no perderlos.</>}
      </p>
      <div className="list">
        {list.length + remote.length === 0 && <div className="invite"><b>Todavía no armaste ninguno</b>Tocá “+ Nuevo” y empezá con tu selección o tu club.</div>}
        {list.map(t => (
          <div key={t.id} className="pl">
            <button className={'art ' + t.sport} style={{ width: 56, height: 56, borderRadius: 14, display: 'grid', placeItems: 'center' }} onClick={() => onOpen(t)} aria-label={`Abrir ${t.name}`}><Logo /></button>
            <button className="grow" style={{ textAlign: 'left' }} onClick={() => onOpen(t)}>
              <b style={{ fontFamily: 'var(--head)', fontSize: 16 }}>{t.name}</b>
              <span>{teamSubtitle(t)}</span>
              <span>{t.xi.filter(Boolean).length}/{t.xi.length} titulares · {t.bench.filter(Boolean).length + (t.dt ? 1 : 0)} en el banco</span>
            </button>
            <button className="icon flat" aria-label="Borrar" onClick={() => del(t.id)}><Icon name="trash" size={18} /></button>
          </div>
        ))}
        {remote.map(t => (
          <div key={t.id} className="pl">
            <button className={'art ' + t.sport} style={{ width: 56, height: 56, borderRadius: 14, display: 'grid', placeItems: 'center' }} onClick={() => onOpen({ ...newTeam({ sport: t.o.s, g: t.o.g, mode: t.o.m, scope: t.o.sc, name: t.o.n }), _resolve: true, _raw: { ...t.o, id: t.id } })} aria-label={`Abrir ${t.name}`}><Logo /></button>
            <button className="grow" style={{ textAlign: 'left' }} onClick={() => onOpen({ ...newTeam({ sport: t.o.s, g: t.o.g, mode: t.o.m, scope: t.o.sc, name: t.o.n }), _resolve: true, _raw: { ...t.o, id: t.id } })}>
              <b style={{ fontFamily: 'var(--head)', fontSize: 16 }}>{t.name}</b>
              <span>{t.sport === 'basket' ? 'Básquet' : 'Fútbol'} · desde otro dispositivo</span>
            </button>
            <button className="icon flat" aria-label="Borrar" onClick={() => del(t.id)}><Icon name="trash" size={18} /></button>
          </div>
        ))}
        {list.length > 0 && list.every(t => t.sport === list[0].sport) && <div className="invite" style={{ marginTop: 14 }}><b>¿Y si armás uno de {list[0].sport === 'futbol' ? 'básquet' : 'fútbol'}?</b>Tocá “+ Nuevo” y probá el otro deporte.</div>}
      </div>
      </>}
    </>
  )
}

function Clubs({ onStart }) {
  const [sport, setSport] = useState(getFav() || 'futbol')
  const [all, setAll] = useState(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState('')
  useEffect(() => { loadClubs().then(setAll) }, [])
  const k = norm(q)
  const groups = useMemo(() => {
    if (!all) return []
    const m = new Map()
    for (const c of all) {
      if (c.sport !== sport) continue
      if (c.country !== 'Argentina' && !k) continue
      if (k && !norm(c.full + ' ' + c.country).includes(k)) continue
      const key = c.country === 'Argentina' ? c.league : `Mundo · ${c.country}`
      if (!m.has(key)) m.set(key, { name: key, level: c.country === 'Argentina' ? c.level : 20, items: [] })
      m.get(key).items.push(c)
    }
    return [...m.values()].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
  }, [all, sport, k])
  const arg = all ? all.filter(c => c.sport === sport && c.country === 'Argentina').length : 0
  return (
    <>
      <div className="top"><h1>Clubes</h1></div>
      <div className="pad stack">
        <Seg items={[['futbol', 'Fútbol'], ['basket', 'Básquet']]} value={sport} onChange={setSport} />
        <input placeholder="Buscar club, ciudad o país…" value={q} onChange={e => setQ(e.target.value)} />
        {all && <p className="small muted">{arg} clubes argentinos de {sport === 'futbol' ? 'AFA (Liga Profesional a Promocional Amateur) y más' : 'Liga Nacional, Liga Argentina, Liga Federal y Liga Femenina'}. {sport === 'futbol' && !k ? 'Buscá para ver clubes del mundo.' : ''}</p>}
        {!all && <div className="empty">Cargando…</div>}
        {groups.map(g => (
          <div key={g.name} className="card">
            <button className="row" style={{ width: '100%' }} onClick={() => setOpen(open === g.name ? '' : g.name)}>
              <b className="grow" style={{ textAlign: 'left', fontFamily: 'var(--head)', fontSize: 16 }}>{g.name}</b><span className="muted small row" style={{ gap: 6, fontWeight: 700 }}>{g.items.length} clubes<Icon name={open === g.name || k ? 'up' : 'down'} size={16} stroke={2.4} /></span>
            </button>
            {(open === g.name || (k && groups.length < 6)) && g.items.map(c => (
              <div key={c.full + c.league} className="pl plain">
                <span className="club-sw"><Icon name="shield" size={18} /></span>
                <span className="grow"><b>{c.name}</b><span>{[c.city, c.league && c.country !== 'Argentina' ? c.country : ''].filter(Boolean).join(' · ')}</span></span>
                <button className="btn sm dark" onClick={() => onStart({ sport, g: c.g || 'M', mode: 'club', scope: c.sc })}>Armar</button>
              </div>
            ))}
          </div>
        ))}
        <a className="btn soft" style={{ borderStyle: 'dashed', borderRadius: 999 }} href={`mailto:${CONTACT}?subject=${encodeURIComponent('Sugerir club para Equipazo')}&body=${encodeURIComponent('Club:\nCiudad:\nLiga:\nDeporte:\n')}`}>¿Falta tu club? Sugerilo</a>
      </div>
    </>
  )
}

function Community({ onOpen, onLeague }) {
  const [part, setPart] = useState('teams')
  const [sport, setSport] = useState(getFav() || 'futbol')
  const [sort, setSort] = useState('week')
  const [list, setList] = useState(null)
  const [err, setErr] = useState(false)
  const { user } = useSession()
  useEffect(() => { setList(null); setErr(false); api('community', { query: { sport, sort, vkey } }).then(r => setList(r.teams)).catch(() => setErr(true)) }, [sport, sort, user?.id])
  async function like(t) {
    if (t.liked) return
    setList(list.map(x => (x.id === t.id ? { ...x, liked: true, likes: x.likes + 1 } : x)))
    try { await api('community', { method: 'POST', body: { action: 'like', id: t.id, vkey } }); track('like', { sport }) } catch {}
  }
  async function unpublish(t) {
    if (!confirm('¿Sacar este equipo de la comunidad?')) return
    try { await api('community', { method: 'POST', body: { action: 'unpublish', id: t.id } }); setList(list.filter(x => x.id !== t.id)) } catch (e) { toast(e.message) }
  }
  return (
    <>
      <div className="top"><h1>Comunidad</h1></div>
      <div className="pad stack">
        <Seg items={[['teams', 'Equipos'], ['leagues', 'Mis ligas']]} value={part} onChange={setPart} />
        {part === 'leagues' ? <LeaguesList onOpen={onLeague} /> : <>
        <Seg items={[['futbol', 'Fútbol'], ['basket', 'Básquet']]} value={sport} onChange={setSport} />
        <div className="row" style={{ gap: 8 }}>
          {[['week', '🏆 Ranking de la semana'], ['new', 'Nuevos']].map(([v, l]) => <button key={v} className={'chip' + (sort === v ? ' on' : '')} onClick={() => setSort(v)}>{l}</button>)}
        </div>
        {err && <div className="empty"><b>No se pudo cargar</b>Probá de nuevo en un rato.</div>}
        {!list && !err && <div className="empty">Cargando…</div>}
        {list?.length === 0 && <div className="invite"><b>{sort === 'week' ? 'Nadie publicó esta semana' : 'Nadie publicó todavía'}</b>Armá tu equipo, tocá “Compartir” y después “Publicar”. ¡Sé el primero del ranking!</div>}
        {list?.map((t, i) => (
          <div key={t.id} className="card row cm">
            {sort === 'week' && <span className={'rank r' + (i + 1)}>{i + 1}</span>}
            <button className="grow" style={{ textAlign: 'left' }} onClick={() => { const o = decodeTeam(t.code); o && onOpen(o) }}>
              <b style={{ fontFamily: 'var(--head)' }}>{t.name}</b><div className="small muted">{[t.author || 'Anónimo', t.scope].filter(Boolean).join(' · ')}</div>
            </button>
            {t.mine ? <button className="icon flat" aria-label="Sacar de la comunidad" onClick={() => unpublish(t)}><Icon name="trash" size={16} /></button>
              : <button className="icon flat" aria-label="Reportar" title="Reportar" onClick={() => report('team', t.id)} style={{ fontSize: 15, opacity: .55 }}>🚩</button>}
            {t.mine ? <span className="likes-ro"><Icon name="heart" size={16} />{t.likes}</span>
              : <button className={'btn sm row ' + (t.liked ? 'dark' : 'soft')} style={{ gap: 6 }} onClick={() => like(t)} aria-label="Me gusta"><Icon name="heart" size={16} />{t.likes}</button>}
          </div>
        ))}
        </>}
        <div className="pinkcard small">Compartí tu placa en X o Instagram con <b>#Equipazo</b> y seguinos en <a href={`https://x.com/${X}`} target="_blank" rel="noreferrer" style={{ fontWeight: 800 }}>@{X}</a>.</div>
      </div>
    </>
  )
}

function Info({ theme, setTheme, onPanel }) {
  const { user, admin } = useSession()
  const [meta, setMeta] = useState(null)
  useEffect(() => { loadMeta().then(setMeta) }, [])
  const n = v => (v ? v.toLocaleString('es-AR') : '…')
  const dark = theme === 'oscuro'
  return (
    <>
      <div className="top"><h1>Info</h1></div>
      <div className="pad stack">
        <div className="hero row" style={{ gap: 14, padding: '22px 20px' }}>
          <Logo big />
          <div><h2 style={{ margin: 0, fontSize: 26 }}>Equipazo</h2><div className="small" style={{ opacity: .92 }}>Armá el equipo de tus sueños. Hecho en Argentina.</div></div>
        </div>
        {admin && <button className="btn dark" onClick={onPanel}>📊 Panel de métricas</button>}
        <div className="card"><div className="lc-title">Tu deporte favorito</div><FavPicker /></div>
        <div className="stats">
          <div><b>{n(meta?.counts?.futbol)}</b><span>futbolistas</span></div>
          <div><b>{n(meta?.counts?.basket)}</b><span>basquetbolistas</span></div>
          <div><b>{n(meta?.clubs)}</b><span>clubes</span></div>
        </div>
        <div className="card">
          <div className="lc-title">De dónde salen los datos</div>
          {[
            ['🇦🇷', 'Fútbol argentino', 'Liga Profesional 2026, todas las categorías de AFA y la historia de cada club'],
            ['🌎', 'Fútbol del mundo', 'Mundiales desde 1930, 35 ligas y los grandes clubes de Europa y Sudamérica'],
            ['🏀', 'Básquet', 'Liga Nacional, NBA, EuroLiga, ACB, 49 ligas y el registro FIBA de 199 países'],
            ['🏅', 'Juegos Olímpicos', 'Todos los jugadores olímpicos de fútbol y básquet'],
          ].map(([, t, d]) => (
            <div key={t} className="lc-row"><b>{t}</b><span>{d}</span></div>
          ))}
          <p className="tiny muted" style={{ margin: '10px 0 0' }}>¿Ves un dato mal o falta alguien? Avisanos y lo corregimos.</p>
        </div>
        <a className="btn dark" href={`mailto:${CONTACT}?subject=${encodeURIComponent('Corrección / jugador para Equipazo')}`}>Sugerir jugador o corrección</a>
        <div className="grid2">
          <a className="btn soft" href={`https://x.com/${X}`} target="_blank" rel="noreferrer"><Icon name="x" size={16} />@{X}</a>
          <a className="btn soft" href={`https://instagram.com/${IG}`} target="_blank" rel="noreferrer"><Icon name="camera" size={16} />Instagram</a>
        </div>
        <button className="card row" role="switch" aria-checked={dark} style={{ width: '100%', textAlign: 'left' }} onClick={() => setTheme(dark ? '' : 'oscuro')}>
          <span className="grow"><b>Modo oscuro</b></span>
          <span className={'switch' + (dark ? ' on' : '')}><i /></span>
        </button>
        <p className="tiny muted" style={{ textAlign: 'center' }}>Proyecto de fans, sin relación con ligas ni clubes.<br /><a href="/privacidad.html">Política de privacidad</a> · <a href="/terminos.html">Términos</a></p>
      </div>
    </>
  )
}
