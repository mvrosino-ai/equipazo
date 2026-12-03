// Carga y búsqueda de jugadores y clubes.
export const norm = (s = '') =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

const STOP = new Set(['club', 'atletico', 'ca', 'cs', 'fc', 'cd', 'de', 'del', 'la', 'el', 'y', 'social', 'deportivo', 'sportivo', 'and', 'the', 'basket', 'bbc', 'sc', 'cf'])
export const clubKey = (s = '') => norm(s).split(' ').filter(w => w && !STOP.has(w)).join(' ')

const cache = {}
export async function loadPlayers(sport) {
  if (cache[sport]) return cache[sport]
  const r = await fetch(`/data/players-${sport}.json`)
  const raw = await r.json()
  cache[sport] = raw.map((p, i) => ({
    id: `${sport[0]}${i}`,
    ...p,
    k: norm(p.n),
    ck: [p.a, ...(p.pr || [])].filter(v => v && v !== 'R').map(clubKey),
  }))
  return cache[sport]
}

let clubsCache
export async function loadClubs() {
  if (clubsCache) return clubsCache
  const r = await fetch('/data/clubs.json')
  clubsCache = (await r.json()).map(c => ({ ...c, k: clubKey(c.name), full: c.city ? `${c.name} (${c.city})` : c.name }))
  return clubsCache
}

export async function loadMeta() {
  try { return await (await fetch('/data/meta.json')).json() } catch { return null }
}

export function playsFor(p, club) {
  const k = clubKey(club)
  if (!k) return false
  return p.ck.some(c => c && (c === k || (k.length >= 4 && (c.includes(k) || k.includes(c)))))
}

export const ERAS = ['1930', '1940', '1950', '1960', '1970', '1980', '1990', '2000', '2010', '2020']
export const eraLabel = e => (e === '2020' ? 'Actual' : `Años ${e.slice(2)}`)

export function countries(list) {
  const m = new Map()
  for (const p of list) if (p.c) m.set(p.c, (m.get(p.c) || 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

export function status(p) {
  if (p.p === 'DT') return p.a ? `DT de ${p.a}` : 'DT'
  if (p.a === 'R') return 'Retirado'
  if (p.a) return p.a
  return ''
}
