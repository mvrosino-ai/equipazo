import { useEffect, useMemo, useState } from 'react'
import { SPORTS, MODES, weekly, BUDGET } from './lib/rules.js'
import { loadPlayers, stopListening, loadClubs, loadMeta, countries, ERAS, eraLabel, norm } from './lib/data.js'
import { store, decodeTeam, hasCommunity, community } from './lib/store.js'
import Builder, { newTeam } from './components/Builder.jsx'
import { teamSubtitle } from './components/ShareSheet.jsx'
import { Logo, Toaster, Sheet, toast, Icon, Seg } from './components/ui.jsx'

const CONTACT = import.meta.env.VITE_CONTACT_EMAIL || 'hola@equipazo.dev.ar'
const X = import.meta.env.VITE_X_HANDLE || 'equipazoapp'
const IG = import.meta.env.VITE_IG_HANDLE || 'equipazo.app'


export default function App() {
  const [tab, setTab] = useState('home')
  const [team, setTeam] = useState(null)
  const [setup, setSetup] = useState(null)
  const [theme, setTheme] = useState(() => (localStorage.getItem('equipazo:theme') === 'oscuro' ? 'oscuro' : ''))
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('equipazo:theme', theme) }, [theme])

  useEffect(() => { // links compartidos: #t= equipo, #d= desafío
    const m = location.hash.match(/^#([td])=(.+)/)
    if (!m) return
    const o = decodeTeam(m[2])
    history.replaceState(null, '', '/')
    if (!o || !['futbol', 'basket'].includes(o.s)) return toast('Link inválido')
    const base = newTeam({ sport: o.s, g: o.g, mode: o.m, scope: o.sc, name: o.n })
    setTeam(m[1] === 't' ? { ...base, _resolve: true, _raw: o } : { ...base, formation: base.formation })
    if (m[1] === 'd') toast('¡Te desafiaron! Armá tu versión')
  }, [])

  const start = cfg => { setSetup(null); setTeam(newTeam(cfg)) }
  if (team) return <div className="app" style={{ paddingBottom: 30 }}><Builder key={team.id} initial={team} onBack={() => { setTeam(null); setTab('teams') }} /><Toaster /></div>

  return (
    <div className="app">
      {tab === 'home' && <Home onSetup={setSetup} onStart={start} />}
      {tab === 'teams' && <Teams onOpen={t => setTeam(t)} onNew={() => setSetup({})} />}
      {tab === 'clubs' && <Clubs onStart={start} />}
      {tab === 'community' && <Community onOpen={o => setTeam({ ...newTeam({ sport: o.s, g: o.g, mode: o.m, scope: o.sc, name: o.n }), _resolve: true, _raw: o })} />}
      {tab === 'info' && <Info theme={theme} setTheme={setTheme} />}
      {setup && <Setup init={setup} onClose={() => setSetup(null)} onStart={start} />}
      <nav className="nav"><div>
        {[['home', 'home', 'Inicio'], ['teams', 'shirt', 'Mis equipos'], ['clubs', 'shield', 'Clubes'], ['community', 'people', 'Comunidad'], ['info', 'info', 'Info']].map(([id, ic, l]) =>
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}><span className="ni"><Icon name={ic} size={tab === id ? 18 : 21} stroke={tab === id ? 2.2 : 2} /></span>{l}</button>)}
      </div></nav>
      <Toaster />
    </div>
  )
}

const CH_DESC = {
  futbol: { seleccion: '¿Quién va al arco? ¿Quién es tu 10? Armalo y desafiá a tus amigos.', club: 'Los mejores de la historia de tu club, en una sola cancha.', epoca: 'Solo vale una década. ¿Cuál fue la mejor?', libre: 'Sin límites de país ni época. El mejor de todos los tiempos.' },
  basket: { seleccion: 'Cinco titulares, banco y DT. ¿Te animás a superar a los originales?', presupuesto: 'Cada jugador cuesta. Armá el mejor quinteto sin pasarte.', libre: 'Cualquier jugador de cualquier liga. Tu quinteto soñado.' },
}
const STEP_C = [['var(--red-soft)', 'var(--red-dark)'], ['var(--green-soft)', 'var(--green-ink)'], ['var(--gold-soft)', 'var(--gold-ink)']]

function Home({ onSetup, onStart }) {
  const w = weekly()
  const [meta, setMeta] = useState(null)
  useEffect(() => { loadMeta().then(setMeta) }, [])
  const total = meta ? meta.counts.futbol + meta.counts.basket : null
  const n = v => v.toLocaleString('es-AR')
  return (
    <>
      <div className="top"><h1><Logo />Equipazo</h1><span className="hello">¡Hola, DT!</span></div>
      <div className="pad stack" style={{ paddingTop: 6 }}>
        <div className="hero">
          <span className="pill">Desafío de la semana #{w.week}</span>
          <h2>{w.t}</h2>
          <p>{CH_DESC[w.s]?.[w.m] || 'Armalo, compartilo y desafiá a tus amigos.'}</p>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <button className="btn" onClick={() => (w.m === 'club' ? onSetup({ sport: w.s, mode: 'club' }) : onStart({ sport: w.s, mode: w.m, scope: w.sc }))}>Jugar el desafío</button>
            <span className="tiny" style={{ fontWeight: 700, opacity: .85 }}>Cambia el lunes</span>
          </div>
        </div>
        <div style={{ marginTop: 22 }}>
          <h3 className="h3">¿Qué armamos hoy?</h3>
          <div className="grid2">
            {SPORTS.filter(s => s.live).map(s => (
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
            {[[<><b>Elegí el modo:</b> selección, tu club, libre, una época o con presupuesto.</>], [<><b>Tocá un lugar</b> en la cancha y elegí al jugador. Sumá suplentes y DT.</>], [<><b>Compartí tu placa</b> y mandale el desafío a tus amigos.</>]].map(([t], i) => (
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
  const [sport, setSport] = useState(init.sport || 'futbol')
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

function Teams({ onOpen, onNew }) {
  const [list, setList] = useState(store.teams())
  return (
    <>
      <div className="top"><h1>Mis equipos</h1><button className="btn sm" onClick={onNew}>+ Nuevo</button></div>
      <p className="pad small muted" style={{ margin: '0 0 14px', fontWeight: 600 }}>Tus equipos se guardan en este teléfono. Tocá uno para seguir armándolo.</p>
      <div className="list">
        {list.length === 0 && <div className="invite"><b>Todavía no armaste ninguno</b>Tocá “+ Nuevo” y empezá con tu selección o tu club.</div>}
        {list.map(t => (
          <div key={t.id} className="pl">
            <button className={'art ' + t.sport} style={{ width: 56, height: 56, borderRadius: 14, display: 'grid', placeItems: 'center' }} onClick={() => onOpen(t)} aria-label={`Abrir ${t.name}`}><Logo /></button>
            <button className="grow" style={{ textAlign: 'left' }} onClick={() => onOpen(t)}>
              <b style={{ fontFamily: 'var(--head)', fontSize: 16 }}>{t.name}</b>
              <span>{teamSubtitle(t)}</span>
              <span>{t.xi.filter(Boolean).length}/{t.xi.length} titulares · {t.bench.filter(Boolean).length + (t.dt ? 1 : 0)} en el banco</span>
            </button>
            <button className="icon flat" aria-label="Borrar" onClick={() => { if (confirm('¿Borrar este equipo?')) { store.deleteTeam(t.id); setList(store.teams()) } }}><Icon name="trash" size={18} /></button>
          </div>
        ))}
        {list.length > 0 && list.every(t => t.sport === list[0].sport) && <div className="invite" style={{ marginTop: 14 }}><b>¿Y si armás uno de {list[0].sport === 'futbol' ? 'básquet' : 'fútbol'}?</b>Tocá “+ Nuevo” y probá el otro deporte.</div>}
      </div>
    </>
  )
}

function Clubs({ onStart }) {
  const [sport, setSport] = useState('futbol')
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

function Community({ onOpen }) {
  const [sport, setSport] = useState('futbol')
  const [list, setList] = useState(null)
  useEffect(() => { if (hasCommunity) { setList(null); community.list(sport).then(setList) } }, [sport])
  return (
    <>
      <div className="top"><h1>Comunidad</h1></div>
      {!hasCommunity ? (
        <div className="pad stack">
          <div className="darkcard"><span className="pill">Muy pronto</span><h2>La tribuna de Equipazo</h2><p>Vas a poder publicar tu equipo, votar los mejores y ver el ranking semanal.</p></div>
          <div className="pinkcard"><b style={{ display: 'block', fontFamily: 'var(--head)', fontSize: 16, marginBottom: 4 }}>Mientras tanto…</b>Compartí tu placa en X o Instagram con <b>#Equipazo</b> y seguinos en <a href={`https://x.com/${X}`} target="_blank" rel="noreferrer" style={{ fontWeight: 800 }}>@{X}</a>.</div>
        </div>
      ) : (
        <>
          <div className="pad stack">
            <Seg items={[['futbol', 'Fútbol'], ['basket', 'Básquet']]} value={sport} onChange={setSport} />
            {!list && <div className="empty">Cargando…</div>}
            {list?.length === 0 && <div className="empty"><b>Nadie publicó todavía</b>¡Sé el primero!</div>}
            {list?.map(t => (
              <div key={t.id} className="card row">
                <button className="grow" style={{ textAlign: 'left' }} onClick={() => { const o = decodeTeam(t.code); o && onOpen(o) }}>
                  <b style={{ fontFamily: 'var(--head)' }}>{t.name}</b><div className="small muted">{[t.scope, t.author].filter(Boolean).join(' · ')}</div>
                </button>
                <button className="btn sm soft row" style={{ gap: 6 }} onClick={async () => { await community.like(t.id); setList(list.map(x => (x.id === t.id ? { ...x, likes: x.likes + 1 } : x))) }}><Icon name="heart" size={16} />{t.likes}</button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}

function Info({ theme, setTheme }) {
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
        <p className="tiny muted" style={{ textAlign: 'center' }}>Proyecto de fans, sin relación con ligas ni clubes.</p>
      </div>
    </>
  )
}
