import { useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import { Sheet, toast, short } from './ui.jsx'
import { encodeTeam, hasCommunity, community } from '../lib/store.js'
import { FORMATIONS, MODES } from '../lib/rules.js'

const STYLES = [['', 'Clásica'], ['dark', 'Noche'], ['mini', 'Minimal']]

export function teamSubtitle(t) {
  const m = MODES.find(x => x.id === t.mode)?.name
  return [t.sport === 'futbol' ? 'Fútbol' : 'Básquet', t.g === 'F' ? 'Femenino' : '', m, t.scope, t.formation].filter(Boolean).join(' · ')
}

export default function ShareSheet({ team, onClose }) {
  const [style, setStyle] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef()
  const url = `${location.origin}/#t=${encodeTeam(team)}`
  const challenge = `${location.origin}/#d=${encodeTeam({ ...team, name: `Desafío: ${team.name}`, xi: team.xi.map(() => null), bench: team.bench.map(() => null), dt: null })}`
  const slots = FORMATIONS[team.sport][team.formation] || []
  const bench = team.bench.filter(Boolean)
  const text = `Armé mi ${team.name} en Equipazo ⚽🏀 ¿El tuyo?`

  async function png() {
    setBusy(true)
    try {
      const data = await toPng(ref.current, { pixelRatio: 3, cacheBust: true, style: { margin: '0' } })
      const blob = await (await fetch(data)).blob()
      const file = new File([blob], 'equipazo.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: `${text} ${url}` })
      else { const a = document.createElement('a'); a.href = data; a.download = 'equipazo.png'; a.click() }
    } catch (e) { if (e?.name !== 'AbortError') toast('No se pudo generar la imagen') }
    setBusy(false)
  }
  const copy = async (u, msg) => { try { await navigator.clipboard.writeText(u); toast(msg) } catch { prompt('Copiá el link', u) } }
  async function publish() {
    try { await community.publish(team, encodeTeam(team)); toast('¡Publicado en la comunidad!') } catch { toast('No se pudo publicar') }
  }

  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginBottom: 10 }}>Compartir</h2>
      <div className="chips" style={{ padding: '0 0 10px' }}>
        {STYLES.map(([v, l]) => <button key={v} className={'chip' + (style === v ? ' on' : '')} onClick={() => setStyle(v)}>{l}</button>)}
      </div>
      <div ref={ref} className={'placa ' + style}>
        <div className="ph"><h3>{team.name}</h3><small>{teamSubtitle(team)}</small></div>
        <div className={'pf ' + team.sport}>
          {slots.map((s, i) => team.xi[i] && <div key={i} className="ps" style={{ left: `${s.x}%`, top: `${s.y}%` }}><i /><b>{short(team.xi[i].n)}</b></div>)}
        </div>
        {(bench.length > 0 || team.dt) && <div className="pb">
          {bench.length > 0 && <div><b>Suplentes:</b> {bench.map(p => p.n).join(', ')}</div>}
          {team.dt && <div><b>DT:</b> {team.dt.n}</div>}
        </div>}
        <div className="pfoot"><span>¿Y el tuyo?</span><span>equipazo.dev.ar</span></div>
      </div>
      <div className="stack" style={{ marginTop: 16 }}>
        <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={png}>{busy ? 'Generando…' : 'Descargar / compartir imagen'}</button>
        <div className="grid2">
          <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}>Publicar en X</a>
          <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}>WhatsApp</a>
          <button className="btn ghost" onClick={() => copy(url, 'Link copiado')}>Copiar link</button>
          <button className="btn ghost" onClick={() => copy(challenge, 'Desafío copiado: mandáselo a un amigo')}>Desafiar amigo</button>
        </div>
        {hasCommunity && <button className="btn ghost" style={{ width: '100%' }} onClick={publish}>Publicar en la comunidad</button>}
      </div>
    </Sheet>
  )
}
