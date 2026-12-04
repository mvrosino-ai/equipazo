// Desafío 1 vs 1 o grupal: el que desafía arma su equipo; cada amigo arma el suyo sin verlo y después se comparan y se vota.
import { handler, getUser, sql, send, clip, okSport, firstName, shortId } from './_lib.js'

// Un mismo link sirve para 1 vs 1 o para un grupo: todos arman a ciegas y después cada uno vota UN equipo (no el propio).
// Los votos se guardan en challenge_votes con entry_id = -1 y pick = 'c' (el que desafió) o el id de la respuesta.
async function load(id, vkey, user) {
  const c = (await sql.query(
    `select id, creator_id, creator_name, sport, title, rules, code, extract(epoch from created_at)*1000 as created
     from challenges where id = $1`, [id]))[0]
  if (!c) return null
  const entries = await sql.query(
    `select id, name, code, vkey, user_id from challenge_entries where challenge_id = $1 and not hidden order by created_at asc limit 200`, [id])
  const votes = await sql.query(
    `select pick, count(*)::int as n from challenge_votes where challenge_id = $1 and entry_id = -1 group by pick`, [id])
  const nv = k => votes.find(v => v.pick === k)?.n || 0
  const isCreator = (!!user && user.id === c.creator_id) || (!!vkey && c.creator_id === `v:${vkey}`)
  const mine = entries.find(e => (vkey && e.vkey === vkey) || (user && e.user_id === user.id))
  const voter = user ? user.id : vkey ? `v:${vkey}` : ''
  const myVote = voter ? (await sql.query('select pick from challenge_votes where challenge_id = $1 and entry_id = -1 and voter = $2', [id, voter]))[0]?.pick || null : null
  const revealed = isCreator || !!mine || !!vkey && (await sql.query('select 1 from events where vkey = $1 and name = $2 and props->>\'id\' = $3 limit 1', [vkey, 'challenge_watch', id])).length > 0
  const teams = [
    { key: 'c', name: firstName(c.creator_name), creator: true, mine: isCreator, code: revealed ? c.code : null, votes: nv('c') },
    ...entries.map(e => ({ key: String(e.id), name: firstName(e.name), mine: mine?.id === e.id, code: revealed ? e.code : null, votes: nv(String(e.id)) })),
  ]
  return {
    id: c.id, sport: c.sport, title: c.title, rules: c.rules, creator: firstName(c.creator_name), created: Number(c.created),
    isCreator, revealed, mine: mine ? String(mine.id) : null, myVote,
    answers: entries.length, totalVotes: teams.reduce((a, t) => a + t.votes, 0),
    teams,
  }
}

export default handler(async (req, res, body) => {
  const user = await getUser(req)

  if (req.method === 'GET' && req.query.mine) { // mis desafíos: los que creé y los que acepté
    const vk = clip(req.query.vkey, 40)
    const ids = [user?.id, vk ? `v:${vk}` : null].filter(Boolean)
    if (!ids.length) return send(res, 200, { challenges: [] })
    const rows = await sql.query(
      `select c.id, c.title, c.sport, c.creator_name, extract(epoch from c.created_at)*1000 as created,
         (c.creator_id = any($1)) as mine,
         (select count(*)::int from challenge_entries e where e.challenge_id = c.id and not e.hidden) as answers,
         (select count(*)::int from challenge_votes v where v.challenge_id = c.id and v.entry_id = -1) as votes,
         (select max(e.created_at) from challenge_entries e where e.challenge_id = c.id) as last_answer
       from challenges c
       where c.creator_id = any($1)
          or c.id in (select challenge_id from challenge_entries where user_id = $2 or vkey = $3)
       order by coalesce((select max(e.created_at) from challenge_entries e where e.challenge_id = c.id), c.created_at) desc
       limit 40`, [ids, user?.id || '', vk || ''])
    return send(res, 200, { challenges: rows.map(r => ({ ...r, created: Number(r.created), creator: firstName(r.creator_name), creator_name: undefined })) })
  }
  if (req.method === 'GET') {
    const c = await load(clip(req.query.id, 20), clip(req.query.vkey, 40), user)
    return c ? send(res, 200, c) : send(res, 404, { error: 'Ese desafío no existe' })
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' })
  const vkey = clip(body.vkey, 40)

  if (body.action === 'create') {
    const guestName = clip(body.name || '', 24).trim()
    if (!user && (!vkey || !guestName)) return send(res, 400, { error: 'Poné tu nombre para desafiar' })
    const sport = okSport(body.sport)
    if (!sport || !body.code || !body.rules) return send(res, 400, { error: 'Falta el equipo' })
    const id = shortId(7)
    await sql.query(
      'insert into challenges (id, creator_id, creator_name, sport, title, rules, code) values ($1,$2,$3,$4,$5,$6,$7)',
      [id, user ? user.id : `v:${vkey}`, user ? firstName(user.name) : guestName, sport, clip(body.title || 'Mi equipazo', 80), clip(body.rules, 2000), clip(body.code, 8000)])
    return send(res, 200, { id })
  }

  const id = clip(body.id, 20)

  if (body.action === 'enter') {
    if (!vkey || !body.code) return send(res, 400, { error: 'Falta tu equipo' })
    const name = clip(user ? firstName(user.name) : body.name, 24).trim()
    if (!name) return send(res, 400, { error: 'Poné tu nombre' })
    const c = (await sql.query('select creator_id from challenges where id = $1', [id]))[0]
    if (!c) return send(res, 404, { error: 'Ese desafío no existe' })
    if ((user && user.id === c.creator_id) || c.creator_id === `v:${vkey}`) return send(res, 400, { error: 'No podés aceptar tu propio desafío' })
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
    const pick = clip(body.pick, 20)
    if (!voter || !pick) return send(res, 400, { error: 'Voto inválido' })
    const c = await load(id, vkey, user)
    if (!c) return send(res, 404, { error: 'Ese desafío no existe' })
    const t = c.teams.find(x => x.key === pick)
    if (!t) return send(res, 400, { error: 'Ese equipo no existe' })
    if (t.mine) return send(res, 400, { error: 'No vale votarte a vos 😉' })
    await sql.query(
      `insert into challenge_votes (challenge_id, entry_id, voter, pick) values ($1,-1,$2,$3)
       on conflict (challenge_id, entry_id, voter) do update set pick = excluded.pick`,
      [id, voter, pick])
    return send(res, 200, await load(id, vkey, user))
  }
  send(res, 400, { error: 'Acción no válida' })
})
