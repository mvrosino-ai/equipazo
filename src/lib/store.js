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
  // equipos de la cuenta que no están en este dispositivo (se abren desde el link)
  cloud: () => read().cloud || [],
  setCloud(list) { write({ ...read(), cloud: list || [] }) },
  seen: () => read().seen,
  setSeen() { write({ ...read(), seen: true }) },
}

// Equipo -> texto corto para la URL
const slim = p => (p ? (p.custom ? { n: p.n, c: p.c, p: p.p, custom: 1 } : p.n) : 0)
export function encodeTeam(t) {
  const o = { s: t.sport, g: t.g, m: t.mode, sc: t.scope, f: t.formation, n: t.name, w: t.week ?? undefined, x: t.xi.map(slim), b: t.bench.map(slim), d: slim(t.dt) }
  const b = btoa(unescape(encodeURIComponent(JSON.stringify(o))))
  return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export function decodeTeam(str) {
  try {
    const b = str.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(decodeURIComponent(escape(atob(b))))
  } catch { return null }
}
