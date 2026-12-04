import { useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import { Sheet, toast, short, Icon } from './ui.jsx'
import { encodeTeam } from '../lib/store.js'
import { api, track, vkey } from '../lib/api.js'
import { requireLogin, cloudTeam, getSession } from '../lib/session.js'
import { FORMATIONS, MODES } from '../lib/rules.js'

const STYLES = [['', 'Cancha'], ['figu-s', 'Figurita'], ['dark', 'Noche']]

export function teamSubtitle(t) {
  const m = MODES.find(x => x.id === t.mode)?.name
  return [t.sport === 'futbol' ? 'Fútbol' : 'Básquet', t.g === 'F' ? 'Femenino' : '', m, t.scope, t.formation].filter(Boolean).join(' · ')
}

export function ruleTitle(t) {
  const sp = t.sport === 'basket' ? 'quinteto' : '11'
  if (t.mode === 'seleccion') return `El ${sp} ideal de ${t.scope}`
  if (t.mode === 'club') return `${t.scope}: el ${sp} de todos los tiempos`
  if (t.mode === 'epoca') return `El mejor ${sp} de los ${String(t.scope).slice(2)}`
  if (t.mode === 'presupuesto') return `El mejor ${sp} con presupuesto`
  return `Tu ${sp} ideal, sin límites`
}
const emptyOf = t => ({ ...t, xi: t.xi.map(() => null), bench: t.bench.map(() => null), dt: null })

export default function ShareSheet({ team, score, onClose }) {
  const [style, setStyle] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef()
  const url = `${location.origin}/#t=${encodeTeam(team)}`
  const [dlink, setDlink] = useState(null)
  const slots = FORMATIONS[team.sport][team.formation] || []
  const bench = team.bench.filter(Boolean)
  const text = `Armé mi ${team.name} en Equipazo ⚽🏀 ¿El tuyo?`

  async function png() {
    setBusy(true)
    try {
      const data = await toPng(ref.current, { pixelRatio: 3, cacheBust: true, style: { margin: '0' } })
      const blob = await (await fetch(data)).blob()
      const file = new File([blob], 'equipazo.png', { type: 'image/png' })
      track('share_png', { sport: team.sport })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: `${text} ${url}` })
      else { const a = document.createElement('a'); a.href = data; a.download = 'equipazo.png'; a.click() }
    } catch (e) { if (e?.name !== 'AbortError') toast('No se pudo generar la imagen') }
    setBusy(false)
  }
  const copy = async (u, msg) => { try { await navigator.clipboard.writeText(u); toast(msg) } catch { prompt('Copiá el link', u) } }
  async function publish() {
    if (!requireLogin('Para publicar en la comunidad entrá con tu cuenta. Así tu equipo queda a tu nombre.', 'team:' + team.id)) return
    try { await api('community', { method: 'POST', body: { action: 'publish', team: cloudTeam(team) } }); track('publish', { sport: team.sport }); toast('¡Publicado en la comunidad!') }
    catch (e) { toast(e.message || 'No se pudo publicar') }
  }
  const [askName, setAskName] = useState(false)
  const [gname, setGname] = useState(() => { try { return localStorage.getItem('equipazo:name') || '' } catch { return '' } })
  async function challenge() {
    if (dlink) return sendChallenge(dlink)
    const user = getSession().user
    if (!user && !gname.trim()) return setAskName(true) // sin cuenta: alcanza con el nombre
    if (!user) { try { localStorage.setItem('equipazo:name', gname.trim()) } catch {} }
    setBusy(true)
    try {
      const r = await api('challenges', { method: 'POST', body: { action: 'create', vkey, name: user ? '' : gname.trim(), sport: team.sport, title: ruleTitle(team), rules: encodeTeam(emptyOf(team)), code: encodeTeam(team) } })
      const link = `${location.origin}/d/${r.id}`
      setDlink(link); track('challenge_create', { sport: team.sport, mode: team.mode })
      await sendChallenge(link)
    } catch (e) { toast(e.message || 'No se pudo crear el desafío') }
    setBusy(false)
  }
  async function sendChallenge(link) {
    const msg = `Te desafío en Equipazo: ${ruleTitle(team)}. Armá el tuyo sin ver el mío y después comparamos. ¿Quién arma el mejor? 👉`
    if (navigator.share) { try { await navigator.share({ title: 'Desafío Equipazo', text: msg, url: link }); return } catch (e) { if (e?.name === 'AbortError') return } }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${msg} ${link}`)}`, '_blank')
  }

  return (
    <Sheet onClose={onClose}>
      <h2>¡Qué equipazo!</h2>
      <p className="sub" style={{ marginBottom: 14 }}>Elegí el estilo de tu placa y mostrala.</p>
      <div className="seg" style={{ marginBottom: 14 }}>
        {STYLES.map(([v, l]) => <button key={v} className={style === v ? 'on' : ''} onClick={() => setStyle(v)}>{l}</button>)}
      </div>
      <div ref={ref} className={'placa ' + style}>
        <div className="ph"><div><h3>{team.name}</h3><small>{teamSubtitle(team)}</small></div><span className="brand">EQUIPAZO</span>{score && <span className="pnota"><b>{score.total}</b>NOTA</span>}</div>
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
        <div className="challenge-cta">
          <div><b>Desafiá a un amigo</b><span>Arma el suyo sin ver el tuyo y después comparan. Los demás votan.</span></div>
          <button className="btn gold" disabled={busy} onClick={challenge}><Icon name="bolt" size={18} />{dlink ? 'Mandar de nuevo' : 'Desafiar'}</button>
        </div>
        {askName && !dlink && <div className="row" style={{ gap: 8 }}>
          <input placeholder="Tu nombre (lo ve tu amigo)" maxLength={24} value={gname} onChange={e => setGname(e.target.value)} autoFocus />
          <button className="btn gold" disabled={busy || !gname.trim()} onClick={challenge}>Listo</button>
        </div>}
        {dlink && <div className="grid2">
          <button className="btn soft" onClick={() => copy(dlink, 'Link del desafío copiado')}><Icon name="link" size={18} />Copiar link</button>
          <button className="btn soft" onClick={() => { onClose(); location.hash = '#c=' + dlink.split('/d/')[1] }}>Ver respuestas</button>
        </div>}
        {dlink && <p className="tiny muted" style={{ margin: 0, textAlign: 'center' }}>Cuando tus amigos respondan, lo ves en Mis equipos → Desafíos.</p>}
        <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={png}>{busy ? 'Un momento…' : 'Descargar / compartir imagen'}</button>
        <div className="grid2">
          <a className="btn soft" target="_blank" rel="noreferrer" onClick={() => track('share_x', { sport: team.sport })} href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}><Icon name="x" size={18} />Publicar en X</a>
          <a className="btn soft" target="_blank" rel="noreferrer" onClick={() => track('share_wa', { sport: team.sport })} href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}><Icon name="chat" size={18} />WhatsApp</a>
        </div>
        <div className="grid2">
          <button className="btn soft" onClick={() => { copy(url, 'Link copiado'); track('share_link', { sport: team.sport }) }}><Icon name="link" size={18} />Copiar link</button>
          <button className="btn soft" onClick={publish}><Icon name="people" size={18} />Publicar</button>
        </div>
      </div>
    </Sheet>
  )
}
