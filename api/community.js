// Comunidad: equipos publicados, likes y ranking semanal.
import { handler, getUser, sql, send, clip, okSport, firstName, weekStart, isAdmin } from './_lib.js'

export default handler(async (req, res, body) => {
  if (req.method === 'GET') {
    const sport = okSport(req.query.sport) || 'futbol'
    const sort = req.query.sort === 'new' ? 'new' : 'week'
    const week = Number(req.query.week) || null
    const vkey = clip(req.query.vkey, 40)
    const user = await getUser(req)
    const liker = user ? user.id : vkey ? `v:${vkey}` : ''
    const args = [sport, liker]
    let where = 't.published and not t.hidden and t.sport = $1'
    if (sort === 'week') { args.push(weekStart()); where += ` and t.published_at >= $${args.length}` }
    if (week) { args.push(week); where += ` and t.week = $${args.length}` }
    const rows = await sql.query(
      `select t.id, t.name, t.sport, t.mode, t.scope, t.code, t.week, t.likes,
              coalesce(t.author, 'Hincha') as author, t.user_id = $2 as mine,
              exists(select 1 from likes l where l.team_id = t.id and l.liker = $2) as liked
       from teams t
       where ${where}
       order by ${sort === 'new' ? 't.published_at desc' : 't.likes desc, t.published_at asc'} limit 60`, args)
    return send(res, 200, { teams: rows.map(r => ({ ...r, author: firstName(r.author) })) })
  }

  if (req.method === 'POST') {
    const action = body.action
    const user = await getUser(req)

    if (action === 'like') {
      const id = clip(body.id, 40)
      const liker = user ? user.id : body.vkey ? `v:${clip(body.vkey, 40)}` : ''
      if (!id || !liker) return send(res, 400, { error: 'Falta información' })
      if (user && (await sql.query('select 1 from teams where id = $1 and user_id = $2', [id, user.id])).length) return send(res, 400, { error: 'No vale darle like a tu propio equipo 😉' })
      const ins = await sql.query('insert into likes (team_id, liker) values ($1, $2) on conflict do nothing returning team_id', [id, liker])
      if (ins.length) await sql.query('update teams set likes = likes + 1 where id = $1', [id])
      const r = await sql.query('select likes from teams where id = $1', [id])
      return send(res, 200, { likes: r[0]?.likes ?? 0, liked: true })
    }

    if (action === 'report') { // cualquiera puede reportar; con 3 reportes se oculta solo
      const kind = body.kind === 'entry' ? 'entry' : 'team'
      const target = clip(String(body.id || ''), 40)
      const reporter = user ? user.id : body.vkey ? `v:${clip(body.vkey, 40)}` : ''
      if (!target || !reporter) return send(res, 400, { error: 'Falta información' })
      await sql.query('insert into reports (kind, target, reporter, reason) values ($1,$2,$3,$4) on conflict do nothing', [kind, target, reporter, clip(body.reason || '', 120)])
      const n = (await sql.query('select count(*)::int as n from reports where kind = $1 and target = $2', [kind, target]))[0].n
      if (n >= 3) {
        if (kind === 'team') await sql.query('update teams set hidden = true where id = $1', [target])
        else await sql.query('update challenge_entries set hidden = true where id = $1', [Number(target) || 0])
      }
      return send(res, 200, { ok: true })
    }

    if (!user) return send(res, 401, { error: 'Tenés que entrar con tu cuenta' })

    if (action === 'publish') {
      const t = body.team || {}
      const sport = okSport(t.sport)
      if (!t.id || !sport || !t.code) return send(res, 400, { error: 'Equipo incompleto' })
      const r = await sql.query(
        `insert into teams (id, user_id, sport, name, mode, scope, code, week, published, published_at, author)
         values ($1,$2,$3,$4,$5,$6,$7,$8,true,now(),$9)
         on conflict (id) do update set name = excluded.name, mode = excluded.mode, scope = excluded.scope,
           code = excluded.code, week = excluded.week, published = true, author = excluded.author,
           published_at = coalesce(teams.published_at, now()), updated_at = now()
         where teams.user_id = excluded.user_id
         returning id`,
        [clip(t.id, 40), user.id, sport, clip(t.name || 'Mi equipazo', 60), clip(t.mode, 20), clip(t.scope, 80), clip(t.code, 8000), Number.isInteger(t.week) ? t.week : null, firstName(user.name)])
      if (!r.length) return send(res, 403, { error: 'Ese equipo no es tuyo' })
      return send(res, 200, { ok: true })
    }

    if (action === 'unpublish') {
      await sql.query('update teams set published = false where id = $1 and user_id = $2', [clip(body.id, 40), user.id])
      return send(res, 200, { ok: true })
    }

    if ((action === 'hide' || action === 'unhide') && isAdmin(user)) { // moderación
      const v = action === 'hide'
      if (body.kind === 'entry') await sql.query('update challenge_entries set hidden = $2 where id = $1', [Number(body.id) || 0, v])
      else await sql.query('update teams set hidden = $2 where id = $1', [clip(String(body.id), 40), v])
      if (!v) await sql.query('delete from reports where kind = $1 and target = $2', [body.kind === 'entry' ? 'entry' : 'team', clip(String(body.id), 40)])
      return send(res, 200, { ok: true })
    }
  }
  send(res, 400, { error: 'Acción no válida' })
})
