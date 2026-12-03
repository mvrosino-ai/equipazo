import { useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import { Sheet, toast, short, Icon } from './ui.jsx'
import { encodeTeam, hasCommunity, community } from '../lib/store.js'
import { FORMATIONS, MODES } from '../lib/rules.js'

const STYLES = [['', 'Cancha'], ['figu-s', 'Figurita'], ['dark', 'Noche']]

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
      <h2>¡Qué equipazo!</h2>
      <p className="sub" style={{ marginBottom: 14 }}>Elegí el estilo de tu placa y mostrala.</p>
      <div className="seg" style={{ marginBottom: 14 }}>
        {STYLES.map(([v, l]) => <button key={v} className={style === v ? 'on' : ''} onClick={() => setStyle(v)}>{l}</button>)}
      </div>
      <div ref={ref} className={'placa ' + style}>
        <div className="ph"><div><h3>{team.name}</h3><small>{teamSubtitle(team)}</small></div><span className="brand">EQUIPAZO</span></div>
        <div className={'pf ' + team.sport}>
          {slots.map((s, i) => team.xi[i] && <div key={i} className="ps" style={{ left: `${s.x}%`, top: `${s.y}%` }}><i /><b>{short(team.xi[i].n)}</b></div>)}
        </div>
        {(bench.length > 0 || team.dt) && <div className="pb">
          {bench.length > 0 && <div><b>Suplentes:</b> {bench.map(p => p.n).join(', ')}</div>}
          {team.dt && <div><b>DT:</b> {team.dt.n}</div>}
        </div>}
        <div className="pfoot"><span>¿Y el tuyo?</span><span>equipazo.dev.ar</span></div>
      </div>
      <div className="stack" style={{ marginTop: 18 }}>
        <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={png}>{busy ? 'Generando…' : 'Descargar / compartir imagen'}</button>
        <div className="grid2">
          <a className="btn soft" target="_blank" rel="noreferrer" href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}><Icon name="x" size={18} />Publicar en X</a>
          <a className="btn soft" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}><Icon name="chat" size={18} />WhatsApp</a>
          <button className="btn soft" onClick={() => copy(url, 'Link copiado')}><Icon name="link" size={18} />Copiar link</button>
          <button className="btn gold" onClick={() => copy(challenge, 'Desafío copiado: mandáselo a un amigo')}><Icon name="bolt" size={18} />Desafiar amigo</button>
        </div>
        {hasCommunity && <button className="btn ghost" style={{ width: '100%' }} onClick={publish}>Publicar en la comunidad</button>}
      </div>
    </Sheet>
  )
}
