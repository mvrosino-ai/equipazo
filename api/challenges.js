// Desafío 1 vs 1: el que desafía arma su equipo; cada amigo arma el suyo sin verlo y después se comparan y se vota.
import { handler, getUser, sql, send, clip, okSport, firstName, shortId } from './_lib.js'

async function load(id, vkey, user) {
  const c = (await sql.query(
    `select id, creator_id, creator_name, sport, title, rules, code, extract(epoch from created_at)*1000 as created
     from challenges where id = $1`, [id]))[0]
  if (!c) return null
  const entries = await sql.query(
    `select e.id, e.name, e.code, e.vkey, e.user_id,
            count(v.*) filter (where v.pick = 'a')::int as va, count(v.*) filter (where v.pick = 'b')::int as vb
     from challenge_entries e left join challenge_votes v on v.entry_id = e.id
     where e.challenge_id = $1 group by e.id order by e.created_at asc limit 200`, [id])
  const isCreator = !!user && user.id === c.creator_id
  const mine = entries.find(e => (vkey && e.vkey === vkey) || (user && e.user_id === user.id))
  const voter = user ? user.id : vkey ? `v:${vkey}` : ''
  const myVotes = voter ? await sql.query('select entry_id, pick from challenge_votes where challenge_id = $1 and voter = $2', [id, voter]) : []
  const revealed = isCreator || !!mine || !!vkey && (await sql.query('select 1 from events where vkey = $1 and name = $2 and props->>\'id\' = $3 limit 1', [vkey, 'challenge_watch', id])).length > 0
  return {
    id: c.id, sport: c.sport, title: c.title, rules: c.rules, creator: firstName(c.creator_name), created: Number(c.created),
    isCreator, revealed, mine: mine ? mine.id : null,
    code: revealed ? c.code : null,
    entries: entries.map(e => ({
      id: e.id, name: firstName(e.name), mine: mine?.id === e.id,
      code: revealed ? e.code : null, va: e.va, vb: e.vb,
      vote: myVotes.find(v => Number(v.entry_id) === Number(e.id))?.pick || null,
    })),
  }
}

export default handler(async (req, res, body) => {
  const user = await getUser(req)

  if (req.method === 'GET') {
    const c = await load(clip(req.query.id, 20), clip(req.query.vkey, 40), user)
    return c ? send(res, 200, c) : send(res, 404, { error: 'Ese desafío no existe' })
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' })
  const vkey = clip(body.vkey, 40)

  if (body.action === 'create') {
    if (!user) return send(res, 401, { error: 'Tenés que entrar con tu cuenta para desafiar' })
    const sport = okSport(body.sport)
    if (!sport || !body.code || !body.rules) return send(res, 400, { error: 'Falta el equipo' })
    const id = shortId(7)
    await sql.query(
      'insert into challenges (id, creator_id, creator_name, sport, title, rules, code) values ($1,$2,$3,$4,$5,$6,$7)',
      [id, user.id, firstName(user.name), sport, clip(body.title || 'Mi equipazo', 80), clip(body.rules, 2000), clip(body.code, 8000)])
    return send(res, 200, { id })
  }

  const id = clip(body.id, 20)

  if (body.action === 'enter') {
    if (!vkey || !body.code) return send(res, 400, { error: 'Falta tu equipo' })
    const name = clip(user ? firstName(user.name) : body.name, 24).trim()
    if (!name) return send(res, 400, { error: 'Poné tu nombre' })
    const c = (await sql.query('select creator_id from challenges where id = $1', [id]))[0]
    if (!c) return send(res, 404, { error: 'Ese desafío no existe' })
    if (user && user.id === c.creator_id) return send(res, 400, { error: 'No podés aceptar tu propio desafío' })
    await sql.query(
      `insert into challenge_entries (challenge_id, vkey, user_id, name, code) values ($1,$2,$3,$4,$5)
       on conflict (challenge_id, vkey) do update set code = excluded.code, name = excluded.name`,
      [id, vkey, user?.id || null, name, clip(body.code, 8000)])
    return send(res, 200, await load(id, vkey, user))
  }

  if (body.action === 'watch') { // ver y votar sin jugar
    if (!vkey) return send(res, 400, { error: 'Falta información' })
    await sql.query('insert into events (vkey, user_id, name, props) values ($1,$2,$3,$4)', [vkey, user?.id || null, 'challenge_watch', JSON.stringify({ id })])
    return send(res, 200, await load(id, vkey, user))
  }

  if (body.action === 'vote') {
    const voter = user ? user.id : vkey ? `v:${vkey}` : ''
    const pick = body.pick === 'a' ? 'a' : body.pick === 'b' ? 'b' : null
    if (!voter || !pick) return send(res, 400, { error: 'Voto inválido' })
    await sql.query(
      `insert into challenge_votes (challenge_id, entry_id, voter, pick) values ($1,$2,$3,$4)
       on conflict (challenge_id, entry_id, voter) do update set pick = excluded.pick`,
      [id, Number(body.entry), voter, pick])
    return send(res, 200, await load(id, vkey, user))
  }
  send(res, 400, { error: 'Acción no válida' })
})
