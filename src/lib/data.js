// Carga y búsqueda de jugadores y clubes.
export const norm = (s = '') =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

const STOP = new Set(['club', 'atletico', 'ca', 'cs', 'fc', 'cd', 'de', 'del', 'la', 'el', 'y', 'social', 'deportivo', 'sportivo', 'and', 'the', 'basket', 'bbc', 'sc', 'cf'])
export const clubKey = (s = '') => norm(s).split(' ').filter(w => w && !STOP.has(w)).join(' ')

const cache = {}
const listeners = {}
function decode(raw, sport, offset) {
  if (Array.isArray(raw)) return raw.map((p, i) => prep({ ...p }, sport, offset + i)) // formato viejo
  const S = raw.s
  return raw.r.map((r, i) => prep({ n: r[0], c: S[r[1]], p: r[2], h: r[3], a: S[r[4]], pr: r[5].map(j => S[j]), e: r[6], $: r[7], t: r[8], g: r[9], x: r[10] || {} }, sport, offset + i))
}
function prep(p, sport, i) {
  p.id = `${sport[0]}${i}`
  p.k = norm(p.n)
  p.ck = [p.a, ...(p.pr || [])].filter(v => v && v !== 'R').map(clubKey)
  return p
}
// Carga la base (rápida) y después, en segundo plano, el resto de la historia.
export async function loadPlayers(sport, onMore) {
  if (onMore) (listeners[sport] = listeners[sport] || new Set()).add(onMore)
  if (cache[sport]) return cache[sport].list
  if (!cache[sport + ':p']) {
    cache[sport + ':p'] = fetch(`/data/players-${sport}.json`).then(r => r.json()).then(raw => {
      const list = decode(raw, sport, 0)
      cache[sport] = { list, full: false }
      loadMeta().then(async meta => {
        const n = meta?.parts?.[sport] || 0
        let full = list
        for (let i = 1; i <= n; i++) {
          try {
            const ex = await (await fetch(`/data/players-${sport}-${i}.json`)).json()
            full = full.concat(decode(ex, sport, full.length))
            cache[sport] = { list: full, full: i === n }
            for (const f of listeners[sport] || []) f(full)
          } catch { break }
        }
      })
      return list
    })
  }
  return cache[sport + ':p']
}
export function stopListening(sport, f) { listeners[sport]?.delete(f) }

let clubsCache
export async function loadClubs() {
  if (clubsCache) return clubsCache
  const r = await fetch('/data/clubs.json')
  const raw = await r.json()
  const seen = {} // homónimos: mismo nombre en ciudades distintas
  for (const c of raw) { const id = c.sport + '|' + clubKey(c.name); (seen[id] = seen[id] || new Set()).add(c.city || '') }
  clubsCache = raw.map(c => {
    const full = c.city ? `${c.name} (${c.city})` : c.name
    return { ...c, k: clubKey(c.name), full, sc: seen[c.sport + '|' + clubKey(c.name)].size > 1 && c.city ? full : c.name } // sc: nombre con ciudad si hay homónimos
  })
  return clubsCache
}

let metaP
export function loadMeta() {
  metaP = metaP || fetch('/data/meta.json').then(r => r.json()).catch(() => null)
  return metaP
}

// Coincidencia de club: exacta, o variantes del mismo nombre ("Boca" = "Boca Juniors"),
// pero sin mezclar clubes distintos ("Independiente" ≠ "Independiente Medellín").
const GENERIC = new Set(['juniors', 'jrs', 'avellaneda', 'almagro', 'buenos', 'aires', 'capital', 'federal', 'caba', 'arg', 'argentina', 'ba', 'sarsfield', 'old', 'boys', 'plate', 'ii', 'reserva', 'mar', 'plata', 'cordoba', 'rosario', 'mendoza', 'tucuman', 'santa', 'fe'])
export function playsFor(p, club) {
  const m = /^(.*) \(([^)]*)\)$/.exec(club || '') // "Independiente (General Pico)": club con homónimos
  if (m) {
    const k = clubKey(m[1]), full = clubKey(m[1] + ' ' + m[2])
    const city = clubKey(m[2].split(',')[0]).split(' ').filter(w => w.length > 2)
    const plainOk = city.every(w => GENERIC.has(w)) // p. ej. Independiente (Avellaneda): el nombre solo también vale
    if (!k) return false
    return p.ck.some(c => c && (c === full || (c.startsWith(k + ' ') && city.some(w => c.slice(k.length + 1).split(' ').includes(w))) || (plainOk && c === k)))
  }
  const k = clubKey(club)
  if (!k) return false
  return p.ck.some(c => {
    if (!c) return false
    if (c === k) return true
    if (k.startsWith(c + ' ') && c.length >= 4) return true // el dato usa el nombre corto
    if (c.startsWith(k + ' ')) return c.slice(k.length + 1).split(' ').every(w => GENERIC.has(w))
    return false
  })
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
