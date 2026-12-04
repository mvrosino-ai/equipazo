// Métricas propias: guarda eventos anónimos (visitas, equipos, compartidos, desafíos).
import { handler, getUser, sql, send, clip } from './_lib.js'

const ALLOWED = new Set([
  'visit', 'team_start', 'team_complete', 'team_save', 'share_open', 'share_png', 'share_x', 'share_wa', 'share_link',
  'challenge_create', 'challenge_open', 'challenge_enter', 'challenge_vote', 'publish', 'like', 'login',
  'player_sheet', 'club_open', 'custom_player', 'fav_sport', 'draft_open', 'draft_pick', 'daily_play', 'daily_win', 'league_create', 'league_join', 'league_play', 'survey',
])

// Dispositivo y ubicación aproximada (por la conexión), sin cookies ni preguntas al usuario
function context(req) {
  const ua = String(req.headers['user-agent'] || '')
  const dec = v => { try { return decodeURIComponent(String(v || '')) } catch { return String(v || '') } }
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Otro'
  const device = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'Tablet' : /Mobi|iPhone|Android/.test(ua) ? 'Celular' : 'Compu'
  const browser = /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV/.test(ua) ? 'Facebook' : /Twitter/.test(ua) ? 'X' : /WhatsApp/.test(ua) ? 'WhatsApp' : /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'Otro'
  return { device, os, browser, country: clip(req.headers['x-vercel-ip-country'] || '', 4), region: clip(dec(req.headers['x-vercel-ip-country-region']), 10), city: clip(dec(req.headers['x-vercel-ip-city']), 60) }
}

export default handler(async (req, res, body) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' })
  const vkey = clip(body.vkey, 40)
  const list = (Array.isArray(body.events) ? body.events : []).filter(e => e && ALLOWED.has(e.n)).slice(0, 30)
  if (!vkey || !list.length) return send(res, 200, { saved: 0 })
  const user = req.headers.authorization ? await getUser(req) : null
  const vals = [], args = []
  const ctx = list.some(e => e.n === 'visit') ? context(req) : null
  for (const e of list) {
    const p = e.n === 'visit' ? { ...(e.p || {}), ...ctx } : (e.p || {})
    args.push(vkey, user?.id || null, e.n, JSON.stringify(p).slice(0, 2000))
    const i = args.length
    vals.push(`($${i - 3}, $${i - 2}, $${i - 1}, $${i}::jsonb)`)
  }
  await sql.query(`insert into events (vkey, user_id, name, props) values ${vals.join(',')}`, args)
  send(res, 200, { saved: list.length })
})
