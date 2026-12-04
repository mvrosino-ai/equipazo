// Equipos guardados en la nube de cada usuario.
import { handler, getUser, isAdmin, sql, send, clip, okSport } from './_lib.js'

export default handler(async (req, res, body) => {
  const user = await getUser(req)
  if (!user) return send(res, 401, { error: 'Tenés que entrar con tu cuenta', why: req._why || '' })

  if (req.method === 'GET') {
    const rows = await sql.query(
      `select id, name, sport, mode, scope, code, week, published, likes, extract(epoch from updated_at)*1000 as updated
       from teams where user_id = $1 and not hidden order by updated_at desc limit 200`, [user.id])
    return send(res, 200, { user: { name: user.name, email: user.email, image: user.image }, admin: isAdmin(user), adminSet: !!process.env.ADMIN_EMAILS, teams: rows })
  }

  if (req.method === 'POST') {
    const list = Array.isArray(body.teams) ? body.teams.slice(0, 100) : [body.team].filter(Boolean)
    let saved = 0
    for (const t of list) {
      const sport = okSport(t.sport)
      if (!t.id || !sport || !t.code) continue
      const r = await sql.query(
        `insert into teams (id, user_id, sport, name, mode, scope, code, week)
         values ($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict (id) do update set name = excluded.name, mode = excluded.mode, scope = excluded.scope,
           code = excluded.code, week = excluded.week, updated_at = now()
         where teams.user_id = excluded.user_id
         returning id`,
        [clip(t.id, 40), user.id, sport, clip(t.name || 'Mi equipazo', 60), clip(t.mode, 20), clip(t.scope, 80), clip(t.code, 8000), Number.isInteger(t.week) ? t.week : null])
      saved += r.length
    }
    return send(res, 200, { saved })
  }

  if (req.method === 'DELETE') {
    const id = clip(req.query.id, 40)
    await sql.query('delete from teams where id = $1 and user_id = $2', [id, user.id])
    await sql.query('delete from likes where team_id = $1', [id])
    return send(res, 200, { ok: true })
  }
  send(res, 405, { error: 'Método no permitido' })
})
