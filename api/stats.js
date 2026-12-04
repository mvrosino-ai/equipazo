// Panel privado de métricas (solo para los mails de ADMIN_EMAILS).
import { handler, getUser, isAdmin, sql, send, hasAuthTable } from './_lib.js'

const TZ = 'America/Argentina/Buenos_Aires'

export default handler(async (req, res) => {
  const user = await getUser(req)
  if (!isAdmin(user)) return send(res, 403, { error: 'Solo para administradores' })
  const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 90)
  const since = `now() - interval '${days} days'`

  const q = (text, args = []) => sql.query(text, args)
  const one = async (text, args) => (await q(text, args))[0] || {}

  const [daily, funnel, shares, sports, modes, refs, players, clubs, totals, retention, users] = await Promise.all([
    q(`select to_char((ts at time zone '${TZ}')::date, 'DD/MM') as day,
              count(distinct vkey) filter (where name = 'visit')::int as visitors,
              count(*) filter (where name = 'team_complete')::int as teams,
              count(*) filter (where name like 'share_%' and name <> 'share_open')::int as shares
       from events where ts > now() - interval '14 days' group by 1, (ts at time zone '${TZ}')::date order by (ts at time zone '${TZ}')::date`),
    one(`select count(distinct vkey) filter (where name = 'visit')::int as visit,
                count(distinct vkey) filter (where name = 'team_start')::int as start,
                count(distinct vkey) filter (where name = 'team_complete')::int as complete,
                count(distinct vkey) filter (where name in ('share_png','share_x','share_wa','share_link','challenge_create','publish'))::int as share,
                count(distinct vkey) filter (where name = 'challenge_create')::int as challenge,
                count(distinct vkey) filter (where name = 'login')::int as login
         from events where ts > ${since}`),
    q(`select name, count(*)::int as n from events where ts > ${since} and (name like 'share_%' or name in ('challenge_create','challenge_enter','challenge_vote','publish','like')) group by 1 order by 2 desc`),
    q(`select props->>'sport' as k, count(*)::int as n from events where ts > ${since} and name = 'team_start' group by 1 order by 2 desc`),
    q(`select props->>'mode' as k, count(*)::int as n from events where ts > ${since} and name = 'team_start' group by 1 order by 2 desc`),
    q(`select coalesce(nullif(props->>'ref',''), 'directo') as k, count(distinct vkey)::int as n from events where ts > ${since} and name = 'visit' group by 1 order by 2 desc limit 10`),
    q(`select p as k, count(*)::int as n from events, jsonb_array_elements_text(coalesce(props->'xi','[]'::jsonb)) p
       where ts > ${since} and name = 'team_complete' group by 1 order by 2 desc limit 15`),
    q(`select props->>'scope' as k, count(*)::int as n from events where ts > ${since} and name = 'team_start' and props->>'mode' = 'club' group by 1 order by 2 desc limit 10`),
    one(`select (select count(*)::int from teams) as cloud_teams,
                (select count(*)::int from teams where published) as published,
                (select count(*)::int from challenges) as challenges,
                (select count(*)::int from challenge_entries) as entries,
                (select count(*)::int from challenge_votes) as votes`),
    one(`with first as (select vkey, min(ts) as f from events where name = 'visit' group by vkey),
              cohort as (select vkey from first where f between now() - interval '14 days' and now() - interval '7 days')
         select count(*)::int as cohort,
                count(*) filter (where exists (select 1 from events e where e.vkey = cohort.vkey and e.name = 'visit' and e.ts > now() - interval '7 days'))::int as back
         from cohort`),
    (async () => (await hasAuthTable()) ? one(`select count(*)::int as n from neon_auth."user"`) : { n: 0 })(),
  ])

  send(res, 200, { days, daily, funnel, shares, sports, modes, refs, players, clubs, totals, retention, users: users.n || 0 })
})
