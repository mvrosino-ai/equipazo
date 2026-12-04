// Utilidades compartidas por las funciones de /api (no es un endpoint: empieza con "_").
import { neon } from '@neondatabase/serverless'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { randomBytes } from 'node:crypto'

export const sql = neon(process.env.DATABASE_URL)

const SCHEMA = [
  `create table if not exists teams (
    id text primary key, user_id text not null, sport text not null, name text not null,
    mode text, scope text, code text not null, week int,
    published boolean not null default false, published_at timestamptz,
    likes int not null default 0, hidden boolean not null default false,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now())`,
  `alter table teams add column if not exists author text`,
  `create index if not exists teams_user on teams (user_id, updated_at desc)`,
  `create index if not exists teams_pub on teams (published, sport, published_at desc)`,
  `create table if not exists likes (team_id text not null, liker text not null, created_at timestamptz not null default now(), primary key (team_id, liker))`,
  `create table if not exists challenges (
    id text primary key, creator_id text not null, creator_name text, sport text not null, title text,
    rules text not null, code text not null, created_at timestamptz not null default now())`,
  `create table if not exists challenge_entries (
    id bigserial primary key, challenge_id text not null, vkey text not null, user_id text, name text not null,
    code text not null, created_at timestamptz not null default now(), unique (challenge_id, vkey))`,
  `create table if not exists challenge_votes (
    challenge_id text not null, entry_id bigint not null, voter text not null, pick text not null,
    created_at timestamptz not null default now(), primary key (challenge_id, entry_id, voter))`,
  `create table if not exists events (
    id bigserial primary key, ts timestamptz not null default now(), vkey text, user_id text, name text not null, props jsonb)`,
  `create index if not exists events_ts on events (ts)`,
  `create index if not exists events_name_ts on events (name, ts)`,
  `create table if not exists profiles (
    user_id text primary key, sport text, club text, province text, age text, email_ok boolean not null default false,
    welcomed boolean not null default false, skipped boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`,
  `create table if not exists reports (
    id bigserial primary key, kind text not null, target text not null, reporter text not null, reason text, created_at timestamptz not null default now(),
    unique (kind, target, reporter))`,
  `alter table challenge_entries add column if not exists hidden boolean not null default false`,
  `create table if not exists leagues (
    id text primary key, owner_id text not null, name text not null, sport text not null, created_at timestamptz not null default now())`,
  `create table if not exists league_members (
    league_id text not null, user_id text not null, name text not null, joined_at timestamptz not null default now(), primary key (league_id, user_id))`,
  `create index if not exists league_members_user on league_members (user_id)`,
  `create table if not exists league_entries (
    league_id text not null, week int not null, user_id text not null, name text not null, code text not null, score int not null,
    updated_at timestamptz not null default now(), primary key (league_id, week, user_id))`,
]
let ready
export function schema() {
  ready = ready || (async () => { for (const q of SCHEMA) await sql.query(q) })().catch(e => { ready = null; throw e })
  return ready
}

let authTable
// La tabla de usuarios de Neon Auth puede no existir hasta el primer registro.
export async function hasAuthTable() {
  if (authTable) return true
  const r = await sql.query(`select to_regclass('neon_auth."user"') is not null as ok`)
  authTable = !!r[0]?.ok
  return authTable
}

let jwks
async function verify(token) {
  jwks = jwks || createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL))
  const { payload } = await jwtVerify(token, jwks)
  return payload
}

// Usuario logueado (o null). Lee el JWT que manda el cliente de Neon Auth;
// si no es un JWT válido, lo prueba como token de sesión (tabla neon_auth.session).
async function fromDb(sqlText, params) {
  try { return (await hasAuthTable()) ? await sql.query(sqlText, params) : [] } catch (e) { console.error('auth db', e.message); return [] }
}
export async function getUser(req) {
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : ''
  if (!token) { req._why = 'sin-token'; return null }
  let p = null
  try { p = await verify(token) } catch (e) { req._why = 'jwt:' + (e.code || e.message); console.warn('jwt no válido:', e.code || e.message, 'partes:', token.split('.').length) }
  let id = p ? String(p.sub || p.id || '') : ''
  let name = p?.name, email = p?.email, image = p?.image
  if (!id) {
    const r = await fromDb('select "userId" as uid from neon_auth."session" where token = $1 and "expiresAt" > now()', [token])
    id = r[0]?.uid || ''
  }
  if (!id) { req._why = (req._why || '') + ' sin-usuario'; console.warn('auth: usuario no encontrado'); return null }
  if (!name || !email) {
    const r = await fromDb('select name, email, image from neon_auth."user" where id = $1', [id])
    if (r[0]) { name = name || r[0].name; email = email || r[0].email; image = image || r[0].image }
  }
  if (!email) console.warn('auth: usuario sin email', id, Object.keys(p || {}).join(','))
  return { id, name: name || 'Hincha', email: email || '', image: image || '' }
}

export function isAdmin(user) {
  const list = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean)
  return !!user?.email && list.includes(user.email.toLowerCase())
}

export const firstName = n => String(n || 'Hincha').trim().split(/\s+/)[0].slice(0, 24)
export const shortId = (n = 7) => {
  const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return [...randomBytes(n)].map(b => abc[b % abc.length]).join('')
}
export const clip = (s, n) => String(s ?? '').slice(0, n)
export const okSport = s => (s === 'futbol' || s === 'basket' ? s : null)

export function send(res, status, data) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.status(status).send(JSON.stringify(data))
}

// Envuelve cada endpoint: crea tablas la primera vez y responde errores en JSON.
export const handler = fn => async (req, res) => {
  try {
    if (!process.env.DATABASE_URL) return send(res, 503, { error: 'Base de datos no configurada' })
    await schema()
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    await fn(req, res, body)
  } catch (e) {
    console.error(e)
    send(res, 500, { error: 'Algo falló. Probá de nuevo.' })
  }
}

// Lunes de la semana actual (hora de Argentina) para el ranking semanal.
export function weekStart() {
  const now = new Date(Date.now() - 3 * 3600e3)
  const d = (now.getUTCDay() + 6) % 7
  const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - d, 3))
  return m.toISOString()
}

// Número de semana igual al de la app (semana 1 = lunes 29/12/2025, hora argentina)
export function weekNumber() {
  return Math.floor((Date.now() - 3 * 3600e3 - Date.UTC(2025, 11, 29)) / 6048e5) + 1
}
