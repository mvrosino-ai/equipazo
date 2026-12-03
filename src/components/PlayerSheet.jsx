import { Sheet, initials } from './ui.jsx'
import { status, eraLabel } from '../lib/data.js'
import { ROLE_NAME } from '../lib/rules.js'

const SRC = { manual: 'Curado a mano', seleccion: 'Selección (Wikipedia)', lpf2026: 'Plantel LPF 2026', lnb2026: 'Plantel LNB 26/27', lnbhist: 'Historia LNB', olympedia: 'Olympedia', mundiales: 'Mundiales FIFA', tm: 'Transfermarkt', nba: 'NBA', espn: 'ESPN', fiba: 'Selecciones FIBA', clubes: 'Historia de clubes', squads: 'Planteles por temporada (footballsquads)', historia: 'Historia de clubes (worldfootball)', ligas: '49 ligas (RealGM)', registro: 'Registro FIBA', custom: 'Cargado por vos' }

export function facts(p) {
  const x = p.x || {}
  return [
    ['País', p.c], ['Posición', ROLE_NAME[p.p] || p.p || 'Sin dato (comodín)'], ['Altura', p.h && `${p.h} m`],
    ['Hoy', status(p) || 'Sin dato'], ['Época', p.e && eraLabel(p.e)], ['Valor', p.$ && `${p.$} pts`],
    ['Partidos Selección', x.caps], ['Goles Selección', x.goals], ['En la Selección', x.nt], ['Pie hábil', x.foot],
    ['Camiseta', x.num], ['Juegos Olímpicos', x.games && x.games.replace(/,/g, ', ')], ['Mundiales', x.wc], ['NBA', x.nba], ['Selección (FIBA)', x.fiba], ['Torneos con la selección', x.torneos], ['Ligas', x.ligas], ['Nacimiento', x.born],
  ].filter(([, v]) => v !== undefined && v !== null && v !== '')
}

export default function PlayerSheet({ p, inTeam, onAdd, onRemove, onCompare, compareWith, onClose }) {
  if (compareWith && compareWith.id !== p.id) return <Compare a={compareWith} b={p} onClose={onClose} />
  const x = p.x || {}
  return (
    <Sheet onClose={onClose}>
      <div className="row" style={{ marginBottom: 14 }}>
        <div className="av" style={{ width: 54, height: 54, fontSize: 18 }}>{initials(p.n)}</div>
        <div className="grow"><h2 style={{ fontSize: 22 }}>{p.n}</h2><div className="muted small">{[p.c, p.g === 'F' ? 'Femenino' : ''].filter(Boolean).join(' · ')}</div></div>
      </div>
      <div className="kv">{facts(p).map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
      {p.t?.length > 0 && <><div className="label" style={{ padding: '14px 0 6px' }}>Títulos y logros</div>
        <div className="tags">{p.t.map(t => <span key={t} className={'tag' + (/Oro|Mundial|Copa|Campe/.test(t) ? ' gold' : '')}>{t}</span>)}</div></>}
      {p.pr?.length > 0 && <><div className="label" style={{ padding: '14px 0 6px' }}>Clubes anteriores</div>
        <div className="tags">{p.pr.map(t => <span key={t} className="tag">{t}</span>)}</div></>}
      {x.note && <p className="small" style={{ marginTop: 14 }}>{x.note}</p>}
      <p className="tiny muted" style={{ marginTop: 14 }}>Fuente: {(x.src || '').split(',').map(s => SRC[s] || s).join(' · ')}. ¿Algo mal? Usá “Sugerir corrección” en Info.</p>
      <div className="row" style={{ marginTop: 14 }}>
        {inTeam ? <button className="btn ghost grow" onClick={onRemove}>Quitar del equipo</button>
          : onAdd && <button className="btn grow" onClick={onAdd}>Agregar al equipo</button>}
        <button className="btn ghost" onClick={onCompare}>Comparar</button>
      </div>
    </Sheet>
  )
}

function Compare({ a, b, onClose }) {
  const fa = Object.fromEntries(facts(a)), fb = Object.fromEntries(facts(b))
  const keys = [...new Set([...Object.keys(fa), ...Object.keys(fb)])].filter(k => k !== 'País' || fa[k] !== fb[k])
  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginBottom: 14 }}>Comparar</h2>
      <div className="cmp">
        <b className="r">{a.n}</b><span /> <b>{b.n}</b>
        {keys.map(k => [<span key={k + 1} className="r">{fa[k] ?? '—'}</span>, <span key={k + 2} className="c">{k}</span>, <span key={k + 3}>{fb[k] ?? '—'}</span>])}
        <span className="r">{a.t?.length || 0}</span><span className="c">Títulos</span><span>{b.t?.length || 0}</span>
      </div>
      <button className="btn ghost" style={{ width: '100%', marginTop: 18 }} onClick={onClose}>Cerrar</button>
    </Sheet>
  )
}
