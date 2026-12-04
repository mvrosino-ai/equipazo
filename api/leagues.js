// Ligas de amigos: grupo privado con link; cada semana cada uno arma el desafío semanal y suma la nota de su equipo.
import { handler, getUser, sql, send, clip, okSport, firstName, shortId, weekNumber } from './_lib.js'

async function load(id, user) {
  const l = (await sql.query('select id, owner_id, name, sport from leagues where id = $1', [id]))[0]
  if (!l) return null
  const week = weekNumber()
  const members = await sql.query('select user_id, name from league_members where league_id = $1 order by joined_at asc limit 100', [id])
  const entries = await sql.query('select week, user_id, name, code, score from league_entries where league_id = $1 and week > $2 order by week desc', [id, week - 12])
  const isMember = !!user && members.some(m => m.user_id === user.id)
  const table = members.map(m => {
    const mine = entries.filter(e => e.user_id === m.user_id)
    return { name: firstName(m.name), me: user?.id === m.user_id, points: mine.reduce((a, e) => a + e.score, 0), played: mine.length, best: Math.max(0, ...mine.map(e => e.score)) }
  }).sort((a, b) => b.points - a.points || b.best - a.best)
  // fecha actual: se ven las notas; los equipos se revelan cuando jugaste vos (o al terminar la semana)
  const played = !!user && entries.some(e => e.week === week && e.user_id === user.id)
  const weeks = [...new Set(entries.map(e => e.week))].map(w => ({
    week: w, current: w === week,
    teams: entries.filter(e => e.week === w).sort((a, b) => b.score - a.score)
      .map(e => ({ name: firstName(e.name), me: user?.id === e.user_id, score: e.score, code: (w < week || played || user?.id === e.user_id) ? e.code : null })),
  }))
  return { id: l.id, name: l.name, sport: l.sport, isOwner: user?.id === l.owner_id, isMember, week, played, members: members.length, table, weeks }
}

export default handler(async (req, res, body) => {
  const user = await getUser(req)
  if (req.method === 'GET') {
    if (req.query.id) {
      const l = await load(clip(req.query.id, 20), user)
      return l ? send(res, 200, l) : send(res, 404, { error: 'Esa liga no existe' })
    }
    if (!user) return send(res, 200, { leagues: [] })
    const rows = await sql.query(
      `select l.id, l.name, l.sport, (select count(*)::int from league_members m2 where m2.league_id = l.id) as members
       from leagues l join league_members m on m.league_id = l.id where m.user_id = $1 order by m.joined_at desc limit 30`, [user.id])
    return send(res, 200, { leagues: rows })
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' })
  if (!user) return send(res, 401, { error: 'Entrá con tu cuenta para jugar en ligas' })
  const id = clip(body.id, 20)

  if (body.action === 'create') {
    const sport = okSport(body.sport)
    const name = clip(body.name, 40).trim()
    if (!sport || !name) return send(res, 400, { error: 'Poné un nombre para la liga' })
    const n = (await sql.query('select count(*)::int as n from leagues where owner_id = $1', [user.id]))[0].n
    if (n >= 20) return send(res, 400, { error: 'Llegaste al máximo de ligas' })
    const nid = shortId(6)
    await sql.query('insert into leagues (id, owner_id, name, sport) values ($1,$2,$3,$4)', [nid, user.id, name, sport])
    await sql.query('insert into league_members (league_id, user_id, name) values ($1,$2,$3)', [nid, user.id, user.name])
    return send(res, 200, { id: nid })
  }
  if (body.action === 'join') {
    const l = (await sql.query('select id from leagues where id = $1', [id]))[0]
    if (!l) return send(res, 404, { error: 'Esa liga no existe' })
    await sql.query('insert into league_members (league_id, user_id, name) values ($1,$2,$3) on conflict do nothing', [id, user.id, user.name])
    return send(res, 200, await load(id, user))
  }
  if (body.action === 'leave') {
    await sql.query('delete from league_members where league_id = $1 and user_id = $2', [id, user.id])
    return send(res, 200, { ok: true })
  }
  if (body.action === 'play') {
    const m = (await sql.query('select 1 from league_members where league_id = $1 and user_id = $2', [id, user.id]))[0]
    if (!m) return send(res, 403, { error: 'Primero sumate a la liga' })
    const score = Math.max(0, Math.min(100, Math.round(Number(body.score) || 0)))
    if (!body.code) return send(res, 400, { error: 'Falta tu equipo' })
    await sql.query(
      `insert into league_entries (league_id, week, user_id, name, code, score) values ($1,$2,$3,$4,$5,$6)
       on conflict (league_id, week, user_id) do update set code = excluded.code, score = excluded.score, updated_at = now()`,
      [id, weekNumber(), user.id, user.name, clip(body.code, 8000), score])
    return send(res, 200, await load(id, user))
  }
  send(res, 400, { error: 'Acción no válida' })
})
