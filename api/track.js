// Métricas propias: guarda eventos anónimos (visitas, equipos, compartidos, desafíos).
import { handler, getUser, sql, send, clip } from './_lib.js'

const ALLOWED = new Set([
  'visit', 'team_start', 'team_complete', 'team_save', 'share_open', 'share_png', 'share_x', 'share_wa', 'share_link',
  'challenge_create', 'challenge_open', 'challenge_enter', 'challenge_vote', 'publish', 'like', 'login',
  'player_sheet', 'club_open', 'custom_player', 'fav_sport', 'draft_open', 'draft_pick', 'daily_play', 'daily_win', 'league_create', 'league_join', 'league_play', 'survey',
])

export default handler(async (req, res, body) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' })
  const vkey = clip(body.vkey, 40)
  const list = (Array.isArray(body.events) ? body.events : []).filter(e => e && ALLOWED.has(e.n)).slice(0, 30)
  if (!vkey || !list.length) return send(res, 200, { saved: 0 })
  const user = req.headers.authorization ? await getUser(req) : null
  const vals = [], args = []
  for (const e of list) {
    args.push(vkey, user?.id || null, e.n, JSON.stringify(e.p || {}).slice(0, 2000))
    const i = args.length
    vals.push(`($${i - 3}, $${i - 2}, $${i - 1}, $${i}::jsonb)`)
  }
  await sql.query(`insert into events (vkey, user_id, name, props) values ${vals.join(',')}`, args)
  send(res, 200, { saved: list.length })
})
