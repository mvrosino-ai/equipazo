// Nota del equipo: calidad, química y equilibrio (0–100).
import { FORMATIONS, fits } from './rules.js'

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const val = p => (p?.$ || 5) + Math.min(4, (p?.t?.length || 0)) * 0.8 // precio + títulos

export function teamScore(t) {
  const xi = t.xi.filter(Boolean)
  const n = t.xi.length
  if (!xi.length) return null
  const slots = FORMATIONS[t.sport][t.formation] || []

  // Calidad: valor medio de los titulares (los huecos cuentan como cero)
  const avg = xi.reduce((a, p) => a + val(p), 0) / n
  const calidad = Math.round(Math.pow(clamp((avg - 5) / 17), 0.65) * 100)

  // Equilibrio: cada titular en su puesto natural; banco y DT suman
  let pos = 0
  t.xi.forEach((p, i) => { if (!p) return; const r = slots[i]?.role; pos += p.p === r ? 1 : fits(p, r) ? 0.6 : 0.2 })
  const bench = t.bench.filter(Boolean).length / Math.max(1, t.bench.length)
  const equilibrio = Math.round(clamp(pos / n * 0.82 + bench * 0.1 + (t.dt ? 0.08 : 0)) * 100)

  // Química: pares que compartieron club, país o época
  let pairs = 0, link = 0
  for (let i = 0; i < xi.length; i++) for (let j = i + 1; j < xi.length; j++) {
    const a = xi[i], b = xi[j]; pairs++
    const club = a.ck?.some(c => c && b.ck?.includes(c))
    link += club ? 1 : 0
    link += a.c && a.c === b.c ? 0.5 : 0
    link += a.e && a.e === b.e ? 0.35 : 0
  }
  const quimica = pairs ? Math.round(clamp(Math.sqrt(link / pairs / 1.2)) * 100) : 0

  const full = xi.length / n
  const total = Math.round((calidad * 0.55 + quimica * 0.2 + equilibrio * 0.25) * (0.4 + 0.6 * full))
  return { total, calidad, quimica, equilibrio, label: label(total) }
}

export function label(v) {
  return v >= 90 ? 'Leyenda' : v >= 80 ? 'Candidato' : v >= 70 ? 'Muy bueno' : v >= 55 ? 'Competitivo' : v >= 40 ? 'En armado' : 'Potrero'
}

// Cuánto mejora la química si sumás a este jugador (para sugerencias)
export function chemWith(p, team) {
  let s = 0
  for (const q of team.xi) {
    if (!q) continue
    if (p.ck?.some(c => c && q.ck?.includes(c))) s += 2
    if (p.c && p.c === q.c) s += 1
    if (p.e && p.e === q.e) s += 0.6
  }
  return s
}
