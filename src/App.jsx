import { useEffect, useMemo, useState } from 'react'
import { SPORTS, MODES, weekly, BUDGET } from './lib/rules.js'
import { loadPlayers, loadClubs, loadMeta, countries, ERAS, eraLabel, norm } from './lib/data.js'
import { store, decodeTeam, hasCommunity, community } from './lib/store.js'
import Builder, { newTeam } from './components/Builder.jsx'
import { teamSubtitle } from './components/ShareSheet.jsx'
import { Logo, Toaster, Sheet, toast } from './components/ui.jsx'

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
        {[['home', '🏠', 'Inicio'], ['teams', '📋', 'Mis equipos'], ['clubs', '🏟️', 'Clubes'], ['community', '🔥', 'Comunidad'], ['info', 'ℹ️', 'Info']].map(([id, ic, l]) =>
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}><span>{ic}</span>{l}</button>)}
      </div></nav>
      <Toaster />
    </div>
  )
}

function Home({ onSetup, onStart }) {
  const w = weekly()
  const [meta, setMeta] = useState(null)
  useEffect(() => { loadMeta().then(setMeta) }, [])
  const total = meta ? meta.counts.futbol + meta.counts.basket : null
  return (
    <>
      <div className="top"><h1><Logo />Equipazo</h1></div>
      <div className="pad stack">
        <div className="hero">
          <div className="small" style={{ opacity: .85 }}>Desafío de la semana #{w.week}</div>
          <h2>{w.t}</h2>
          <button className="btn sm" onClick={() => (w.m === 'club' ? onSetup({ sport: w.s, mode: 'club' }) : onStart({ sport: w.s, mode: w.m, scope: w.sc }))}>Jugar el desafío</button>
        </div>
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 10 }}>Armá tu equipo ideal</h2>
          <div className="grid2">
            {SPORTS.map(s => (
              <button key={s.id} className={'tile' + (s.live ? '' : ' off')} onClick={() => (s.live ? onSetup({ sport: s.id }) : toast(`${s.name} llega pronto`))}>
                {!s.live && <span className="badge">Pronto</span>}
                <span className="ic">{s.icon}</span><b>{s.name}</b>
                <span className="small muted">{s.live ? (meta ? `${meta.counts[s.id].toLocaleString('es-AR')} jugadores` : '…') : 'Próximamente'}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="card">
          <b style={{ fontFamily: 'var(--head)' }}>Cómo se juega</b>
          <ol className="small" style={{ margin: '8px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
            <li>Elegí deporte, rama y modo (selección, club, libre, época o presupuesto).</li>
            <li>Tocá un puesto en la cancha y elegí al jugador. Sumá suplentes y DT.</li>
            <li>Guardalo y compartí la placa. Desafiá a tus amigos con un link.</li>
          </ol>
        </div>
        {total && <p className="tiny muted" style={{ textAlign: 'center' }}>{total.toLocaleString('es-AR')} jugadores · {meta.clubs.toLocaleString('es-AR')} clubes · actualizado {meta.updated}</p>}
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
    setScope('')
    if (mode === 'seleccion') { const fill = all => setList(countries(all.filter(p => p.g === g)).map(([c, n]) => ({ v: c, l: c, s: `${n} jugadores` }))); loadPlayers(sport, fill).then(fill) }
    else if (mode === 'club') loadClubs().then(cs => setList(cs.filter(c => c.sport === sport && (c.g === g || g === 'M')).sort((a, b) => (a.country === 'Argentina' ? 0 : 1) - (b.country === 'Argentina' ? 0 : 1) || a.level - b.level)
      .map(c => ({ v: c.name, l: c.full, s: c.league || c.country }))))
    else if (mode === 'epoca') setList([...ERAS].reverse().map(e => ({ v: e, l: eraLabel(e) })))
    else setList([])
  }, [sport, g, mode])
  const k = norm(q)
  const shown = list.filter(o => !k || norm(o.l).includes(k)).slice(0, 60)
  const needs = ['seleccion', 'club', 'epoca'].includes(mode)
  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginBottom: 12 }}>Nuevo equipo</h2>
      <div className="label" style={{ padding: '0 0 6px' }}>Deporte</div>
      <div className="grid2">{SPORTS.filter(s => s.live).map(s => <button key={s.id} className={'tile' + (sport === s.id ? ' on' : '')} onClick={() => setSport(s.id)}><span className="ic">{s.icon}</span><b>{s.name}</b></button>)}</div>
      <div className="label" style={{ padding: '12px 0 6px' }}>Rama</div>
      <div className="row">{[['M', 'Masculino'], ['F', 'Femenino']].map(([v, l]) => <button key={v} className={'chip' + (g === v ? ' on' : '')} onClick={() => setG(v)}>{l}</button>)}</div>
      <div className="label" style={{ padding: '12px 0 6px' }}>Modo</div>
      <div className="stack">{MODES.map(m => (
        <button key={m.id} className={'tile' + (mode === m.id ? ' on' : '')} style={{ width: '100%', display: 'flex', gap: 12, alignItems: 'center', padding: 12 }} onClick={() => setMode(m.id)}>
          <span className="ic">{m.icon}</span><span><b style={{ marginTop: 0 }}>{m.name}</b><span className="small muted">{m.id === 'presupuesto' ? `${BUDGET[sport]} pts para todo el plantel` : m.desc}</span></span>
        </button>))}
      </div>
      {needs && <>
        <div className="label" style={{ padding: '12px 0 6px' }}>{mode === 'seleccion' ? 'País' : mode === 'club' ? 'Club' : 'Época'}</div>
        {mode !== 'epoca' && <input placeholder={mode === 'club' ? 'Buscá tu club (ej: Ferro, Atenas, Boca)' : 'Buscá un país'} value={q} onChange={e => setQ(e.target.value)} />}
        <div style={{ maxHeight: 240, overflowY: 'auto', marginTop: 8 }}>
          {shown.map(o => <button key={o.v + o.l} className="pl" style={{ width: '100%', textAlign: 'left' }} onClick={() => setScope(o.v)}>
            <span className="grow"><b>{o.l}</b>{o.s && <span>{o.s}</span>}</span>{scope === o.v && <span className="add in">✓</span>}
          </button>)}
        </div>
      </>}
      <button className="btn" style={{ width: '100%', marginTop: 14 }} disabled={needs && !scope} onClick={() => onStart({ sport, g, mode, scope })}>Empezar a armar</button>
    </Sheet>
  )
}

function Teams({ onOpen, onNew }) {
  const [list, setList] = useState(store.teams())
  return (
    <>
      <div className="top"><h1>Mis equipos</h1><button className="btn sm" onClick={onNew}>+ Nuevo</button></div>
      <div className="pad stack">
        {list.length === 0 && <div className="empty"><b>Todavía no armaste ninguno</b>Tocá “+ Nuevo” y empezá con tu selección o tu club.</div>}
        {list.map(t => (
          <div key={t.id} className="card row">
            <button className="grow" style={{ textAlign: 'left' }} onClick={() => onOpen(t)}>
              <b style={{ fontFamily: 'var(--head)' }}>{t.name}</b>
              <div className="small muted">{teamSubtitle(t)}</div>
              <div className="tiny muted">{t.xi.filter(Boolean).length + t.bench.filter(Boolean).length + (t.dt ? 1 : 0)} elegidos</div>
            </button>
            <button className="icon" aria-label="Borrar" onClick={() => { if (confirm('¿Borrar este equipo?')) { store.deleteTeam(t.id); setList(store.teams()) } }}>🗑</button>
          </div>
        ))}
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
      <div className="chips">{[['futbol', '⚽ Fútbol'], ['basket', '🏀 Básquet']].map(([v, l]) => <button key={v} className={'chip' + (sport === v ? ' on' : '')} onClick={() => setSport(v)}>{l}</button>)}</div>
      <div className="pad stack">
        <input placeholder="Buscar club, ciudad o país…" value={q} onChange={e => setQ(e.target.value)} />
        {all && <p className="small muted">{arg} clubes argentinos de {sport === 'futbol' ? 'AFA (Liga Profesional a Promocional Amateur) y más' : 'Liga Nacional, Liga Argentina, Liga Federal y Liga Femenina'}. {sport === 'futbol' && !k ? 'Buscá para ver clubes del mundo.' : ''}</p>}
        {!all && <div className="empty">Cargando…</div>}
        {groups.map(g => (
          <div key={g.name} className="card">
            <button className="row" style={{ width: '100%' }} onClick={() => setOpen(open === g.name ? '' : g.name)}>
              <b className="grow" style={{ textAlign: 'left', fontFamily: 'var(--head)' }}>{g.name}</b><span className="muted small">{g.items.length} {open === g.name || k ? '▴' : '▾'}</span>
            </button>
            {(open === g.name || (k && groups.length < 6)) && g.items.map(c => (
              <div key={c.full + c.league} className="pl">
                <span className="grow"><b>{c.name}</b><span>{[c.city, c.league && c.country !== 'Argentina' ? c.country : ''].filter(Boolean).join(' · ')}</span></span>
                <button className="btn sm ghost" onClick={() => onStart({ sport, g: c.g || 'M', mode: 'club', scope: c.name })}>Armar</button>
              </div>
            ))}
          </div>
        ))}
        <a className="btn ghost" href={`mailto:${CONTACT}?subject=${encodeURIComponent('Sugerir club para Equipazo')}&body=${encodeURIComponent('Club:\nCiudad:\nLiga:\nDeporte:\n')}`}>¿Falta tu club? Sugerilo</a>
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
          <div className="empty"><b>Muy pronto</b>Vas a poder publicar tu equipo, votar los mejores y ver el ranking semanal.</div>
          <div className="card small">Mientras tanto, compartí tu placa en X o Instagram con <b>#Equipazo</b> y seguinos en <a href={`https://x.com/${X}`} target="_blank" rel="noreferrer">@{X}</a>.</div>
        </div>
      ) : (
        <>
          <div className="chips">{[['futbol', '⚽ Fútbol'], ['basket', '🏀 Básquet']].map(([v, l]) => <button key={v} className={'chip' + (sport === v ? ' on' : '')} onClick={() => setSport(v)}>{l}</button>)}</div>
          <div className="pad stack">
            {!list && <div className="empty">Cargando…</div>}
            {list?.length === 0 && <div className="empty"><b>Nadie publicó todavía</b>¡Sé el primero!</div>}
            {list?.map(t => (
              <div key={t.id} className="card row">
                <button className="grow" style={{ textAlign: 'left' }} onClick={() => { const o = decodeTeam(t.code); o && onOpen(o) }}>
                  <b style={{ fontFamily: 'var(--head)' }}>{t.name}</b><div className="small muted">{[t.scope, t.author].filter(Boolean).join(' · ')}</div>
                </button>
                <button className="btn sm ghost" onClick={async () => { await community.like(t.id); setList(list.map(x => (x.id === t.id ? { ...x, likes: x.likes + 1 } : x))) }}>❤ {t.likes}</button>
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
        <div className="hero" style={{ textAlign: 'center', padding: '26px 18px' }}>
          <div className="logo big"><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
          <h2 style={{ margin: '12px 0 4px', fontSize: 24 }}>Equipazo</h2>
          <div className="small" style={{ opacity: .9 }}>Armá tu equipo ideal de fútbol y básquet</div>
        </div>
        <div className="stats">
          <div><b>{n(meta?.counts?.futbol)}</b><span>futbolistas</span></div>
          <div><b>{n(meta?.counts?.basket)}</b><span>basquetbolistas</span></div>
          <div><b>{n(meta?.clubs)}</b><span>clubes</span></div>
        </div>
        <div className="card list-card">
          <div className="lc-title">De dónde salen los datos</div>
          {[
            ['🇦🇷', 'Fútbol argentino', 'Liga Profesional 2026, todas las categorías de AFA y la historia de cada club'],
            ['🌎', 'Fútbol del mundo', 'Mundiales desde 1930, 35 ligas y los grandes clubes de Europa y Sudamérica'],
            ['🏀', 'Básquet', 'Liga Nacional, NBA, EuroLiga, ACB, 49 ligas y el registro FIBA de 199 países'],
            ['🏅', 'Juegos Olímpicos', 'Todos los jugadores olímpicos de fútbol y básquet'],
          ].map(([ic, t, d]) => (
            <div key={t} className="lc-row"><span className="lc-ic">{ic}</span><div><b>{t}</b><span>{d}</span></div></div>
          ))}
          <p className="tiny muted" style={{ margin: '10px 0 0' }}>¿Ves un dato mal o falta alguien? Avisanos y lo corregimos.</p>
        </div>
        <a className="btn" href={`mailto:${CONTACT}?subject=${encodeURIComponent('Corrección / jugador para Equipazo')}`}>Sugerir jugador o corrección</a>
        <div className="grid2">
          <a className="btn ghost" href={`https://x.com/${X}`} target="_blank" rel="noreferrer">𝕏 @{X}</a>
          <a className="btn ghost" href={`https://instagram.com/${IG}`} target="_blank" rel="noreferrer">Instagram</a>
        </div>
        <button className="card row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setTheme(dark ? '' : 'oscuro')}>
          <span className="grow"><b>Modo oscuro</b></span>
          <span className={'switch' + (dark ? ' on' : '')}><i /></span>
        </button>
        <p className="tiny muted" style={{ textAlign: 'center' }}>Hecho en Argentina 🇦🇷 · Proyecto de fans, sin relación con ligas ni clubes.</p>
      </div>
    </>
  )
}
