// Login (Neon Auth), llamadas a /api y métricas propias.
const AUTH_URL = import.meta.env.VITE_NEON_AUTH_URL
export const hasAuth = !!AUTH_URL

// Identificador anónimo del dispositivo (para métricas y desafíos sin cuenta)
export const vkey = (() => {
  try {
    let k = localStorage.getItem('equipazo:vkey')
    if (!k) { k = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('equipazo:vkey', k) }
    return k
  } catch { return 'anon' }
})()

let clientP
function auth() {
  if (!hasAuth) return Promise.reject(new Error('Login no configurado'))
  clientP = clientP || import('@neondatabase/neon-js/auth').then(m => m.createAuthClient(AUTH_URL))
  return clientP
}

export async function currentUser() {
  if (!hasAuth) return null
  try {
    const c = await auth()
    const s = await c.getSession()
    const u = s?.data?.user
    return u ? { id: u.id, name: u.name || 'Hincha', email: u.email, image: u.image } : null
  } catch { return null }
}

export async function signInGoogle(back) {
  const c = await auth()
  try { sessionStorage.setItem('equipazo:after-login', back || location.hash || '') } catch {}
  track('login', { step: 'start' })
  await flush()
  const r = await c.signIn.social({ provider: 'google', callbackURL: location.origin + '/' })
  if (r?.error) throw new Error(r.error.code === 'INVALID_CALLBACKURL' ? 'Este dominio no está habilitado para entrar con Google' : r.error.message || 'No se pudo abrir el login')
}

export async function signOut() {
  tokCache = null
  const c = await auth()
  await c.signOut()
}

let tokCache = null // { t, exp }
async function token() {
  if (!hasAuth) return null
  if (tokCache && tokCache.exp > Date.now()) return tokCache.t
  const keep = t => { if (t) tokCache = { t, exp: Date.now() + 4 * 60e3 }; return t }
  // 1) endpoint /token de Neon Auth (JWT firmado)
  try {
    const r = await fetch(AUTH_URL.replace(/\/$/, '') + '/token', { credentials: 'include' })
    if (r.ok) { const t = (await r.json())?.token; if (t) return keep(t) }
  } catch {}
  // 2) cliente oficial
  try { const c = await auth(); const t = await c.getJWTToken?.(); if (t) return keep(t) } catch {}
  try { const c = await auth(); const s = await c.getSession(); if (s?.data?.session?.token) return keep(s.data.session.token) } catch {}
  return null
}
export function clearToken() { tokCache = null }
export async function authDiag() {
  const t = await token()
  let r = null
  try { r = await fetch('/api/teams', { headers: t ? { Authorization: `Bearer ${t}` } : {} }); r = { status: r.status, body: await r.json() } } catch (e) { r = { error: e.message } }
  return { hasToken: !!t, parts: t ? t.split('.').length : 0, ...r }
}

export async function api(path, { method = 'GET', body, query } = {}) {
  const t = await token()
  const qs = query ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')).toString() : ''
  const r = await fetch(`/api/${path}${qs}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  let data = null
  try { data = await r.json() } catch {}
  if (!r.ok) { const e = new Error(data?.error || 'No pudimos conectarnos'); e.status = r.status; throw e }
  return data
}

// Métricas: se juntan y se mandan de a tandas
let queue = [], timer
export function track(n, p) {
  queue.push({ n, p })
  clearTimeout(timer)
  timer = setTimeout(flush, 1500)
}
export async function flush() {
  if (!queue.length) return
  const events = queue.splice(0, 30)
  const payload = JSON.stringify({ vkey, events })
  try {
    const t = await token()
    await fetch('/api/track', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: payload })
  } catch {}
}
if (typeof window !== 'undefined') {
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
}
