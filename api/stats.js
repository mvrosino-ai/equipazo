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

  const by = f => q(`select props->>'${f}' as k, count(distinct vkey)::int as n from events where name = 'visit' and ts > ${since} and coalesce(props->>'${f}','') <> '' group by 1 order by 2 desc limit 15`)
  const AR = { B: 'Buenos Aires', C: 'CABA', K: 'Catamarca', H: 'Chaco', U: 'Chubut', X: 'Córdoba', W: 'Corrientes', E: 'Entre Ríos', P: 'Formosa', Y: 'Jujuy', L: 'La Pampa', F: 'La Rioja', M: 'Mendoza', N: 'Misiones', Q: 'Neuquén', R: 'Río Negro', A: 'Salta', J: 'San Juan', D: 'San Luis', Z: 'Santa Cruz', S: 'Santa Fe', G: 'Santiago del Estero', V: 'Tierra del Fuego', T: 'Tucumán' }
  const [devices, oss, browsers, countries, regionsRaw, cities] = await Promise.all(['device', 'os', 'browser', 'country', 'region', 'city'].map(by))
  const regions = (await q(`select props->>'region' as k, count(distinct vkey)::int as n from events where name = 'visit' and ts > ${since} and props->>'country' = 'AR' and coalesce(props->>'region','') <> '' group by 1 order by 2 desc limit 24`)).map(r => ({ k: AR[r.k] || r.k, n: r.n }))
  const tech = { devices, oss, browsers, countries, regions, cities }
  const survey = await q(`select coalesce(sport,'—') as sport, coalesce(province,'—') as province, coalesce(age,'—') as age, coalesce(club,'') as club, email_ok, skipped from profiles`)
  const cnt = (rows, f) => Object.entries(rows.reduce((a, r) => { const k = f(r); if (k) a[k] = (a[k] || 0) + 1; return a }, {})).map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n).slice(0, 15)
  const answered = survey.filter(r => !r.skipped)
  const profile = { total: survey.length, answered: answered.length, emailOk: survey.filter(r => r.email_ok).length,
    sport: cnt(answered, r => r.sport), province: cnt(answered, r => r.province), age: cnt(answered, r => r.age), club: cnt(answered, r => r.club) }
  const reports = await q(`select r.kind, r.target, count(*)::int as n, max(r.created_at) as last,
      coalesce(t.name, e.name) as name, coalesce(t.hidden, e.hidden) as hidden
    from reports r left join teams t on r.kind = 'team' and t.id = r.target
    left join challenge_entries e on r.kind = 'entry' and e.id::text = r.target
    group by r.kind, r.target, t.name, e.name, t.hidden, e.hidden order by last desc limit 30`)
  send(res, 200, { tech, profile, reports, days, daily, funnel, shares, sports, modes, refs, players, clubs, totals, retention, users: users.n || 0 })
})
