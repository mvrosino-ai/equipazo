// Guardado local, links para compartir y comunidad opcional (Supabase).
const KEY = 'equipazo:v1'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const write = s => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch {} }

export const store = {
  teams: () => read().teams || [],
  saveTeam(t) {
    const s = read(); const list = s.teams || []
    const i = list.findIndex(x => x.id === t.id)
    if (i >= 0) list[i] = t; else list.unshift(t)
    write({ ...s, teams: list.slice(0, 100) })
  },
  deleteTeam(id) { const s = read(); write({ ...s, teams: (s.teams || []).filter(t => t.id !== id) }) },
  custom: sport => (read().custom || []).filter(p => p.sport === sport),
  addCustom(p) { const s = read(); write({ ...s, custom: [...(s.custom || []), p] }) },
  seen: () => read().seen,
  setSeen() { write({ ...read(), seen: true }) },
}

// Equipo -> texto corto para la URL
const slim = p => (p ? (p.custom ? { n: p.n, c: p.c, p: p.p, custom: 1 } : p.n) : 0)
export function encodeTeam(t) {
  const o = { s: t.sport, g: t.g, m: t.mode, sc: t.scope, f: t.formation, n: t.name, x: t.xi.map(slim), b: t.bench.map(slim), d: slim(t.dt) }
  const b = btoa(unescape(encodeURIComponent(JSON.stringify(o))))
  return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export function decodeTeam(str) {
  try {
    const b = str.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(decodeURIComponent(escape(atob(b))))
  } catch { return null }
}

// Comunidad (opcional)
const SB = import.meta.env.VITE_SUPABASE_URL
const KEYA = import.meta.env.VITE_SUPABASE_ANON_KEY
export const hasCommunity = !!(SB && KEYA)
const h = { apikey: KEYA, Authorization: `Bearer ${KEYA}`, 'Content-Type': 'application/json' }
export const community = {
  async publish(t, code) {
    const r = await fetch(`${SB}/rest/v1/teams`, { method: 'POST', headers: { ...h, Prefer: 'return=representation' },
      body: JSON.stringify({ name: t.name, sport: t.sport, gender: t.g, mode: t.mode, scope: t.scope || null, code, author: t.author || null }) })
    if (!r.ok) throw new Error('No se pudo publicar')
    return (await r.json())[0]
  },
  async list(sport, order = 'likes') {
    const r = await fetch(`${SB}/rest/v1/teams?select=*&sport=eq.${sport}&hidden=eq.false&order=${order}.desc&limit=50`, { headers: h })
    return r.ok ? r.json() : []
  },
  async like(id) { await fetch(`${SB}/rest/v1/rpc/like_team`, { method: 'POST', headers: h, body: JSON.stringify({ team_id: id }) }) },
  async suggest(kind, payload) {
    const r = await fetch(`${SB}/rest/v1/suggestions`, { method: 'POST', headers: h, body: JSON.stringify({ kind, payload }) })
    return r.ok
  },
}
