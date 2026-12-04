// Deportes, formaciones, modos y desafíos.
export const SPORTS = [
  { id: 'futbol', name: 'Fútbol', icon: '⚽', live: true },
  { id: 'basket', name: 'Básquet', icon: '🏀', live: true },
  { id: 'voley', name: 'Vóley', icon: '🏐' },
  { id: 'rugby', name: 'Rugby', icon: '🏉' },
  { id: 'hockey', name: 'Hockey', icon: '🏑' },
  { id: 'handball', name: 'Handball', icon: '🤾' },
]

// x, y en % del campo (y=0 arriba = ataque). role = posición ideal.
const F = (rows) => rows.flatMap(([role, y, xs]) => xs.map(x => ({ role, x, y })))
export const FORMATIONS = {
  futbol: {
    '4-3-3': F([['DEL', 16, [20, 50, 80]], ['MED', 44, [25, 50, 75]], ['DEF', 70, [12, 37, 63, 88]], ['ARQ', 90, [50]]]),
    '4-4-2': F([['DEL', 16, [35, 65]], ['MED', 44, [12, 37, 63, 88]], ['DEF', 70, [12, 37, 63, 88]], ['ARQ', 90, [50]]]),
    '4-2-3-1': F([['DEL', 12, [50]], ['MED', 32, [20, 50, 80]], ['MED', 52, [35, 65]], ['DEF', 72, [12, 37, 63, 88]], ['ARQ', 90, [50]]]),
    '3-5-2': F([['DEL', 16, [35, 65]], ['MED', 42, [10, 30, 50, 70, 90]], ['DEF', 70, [25, 50, 75]], ['ARQ', 90, [50]]]),
    '4-3-1-2': F([['DEL', 12, [35, 65]], ['MED', 30, [50]], ['MED', 50, [25, 50, 75]], ['DEF', 72, [12, 37, 63, 88]], ['ARQ', 90, [50]]]),
    '5-3-2': F([['DEL', 16, [35, 65]], ['MED', 42, [25, 50, 75]], ['DEF', 68, [8, 29, 50, 71, 92]], ['ARQ', 90, [50]]]),
    '3-4-3': F([['DEL', 16, [20, 50, 80]], ['MED', 42, [12, 37, 63, 88]], ['DEF', 70, [25, 50, 75]], ['ARQ', 90, [50]]]),
  },
  basket: {
    'Clásico': [
      { role: 'Pívot', x: 50, y: 22 }, { role: 'Ala-pívot', x: 22, y: 36 }, { role: 'Alero', x: 80, y: 40 },
      { role: 'Escolta', x: 30, y: 66 }, { role: 'Base', x: 62, y: 80 },
    ],
    'Small ball': [
      { role: 'Ala-pívot', x: 50, y: 24 }, { role: 'Alero', x: 18, y: 40 }, { role: 'Alero', x: 82, y: 40 },
      { role: 'Escolta', x: 30, y: 68 }, { role: 'Base', x: 66, y: 80 },
    ],
    'Doble pívot': [
      { role: 'Pívot', x: 34, y: 22 }, { role: 'Pívot', x: 66, y: 22 }, { role: 'Alero', x: 50, y: 46 },
      { role: 'Escolta', x: 28, y: 70 }, { role: 'Base', x: 68, y: 80 },
    ],
  },
}
export const BENCH = { futbol: 9, basket: 7 }
export const ROLES = { futbol: ['ARQ', 'DEF', 'MED', 'DEL'], basket: ['Base', 'Escolta', 'Alero', 'Ala-pívot', 'Pívot'] }
export const ROLE_NAME = { ARQ: 'Arquero', DEF: 'Defensor', MED: 'Mediocampista', DEL: 'Delantero', DT: 'Director técnico' }

export function fits(p, role) {
  if (!p.p) return true // sin dato de posición: comodín
  if (p.p === role) return true
  if (p.p === 'Interno') return role === 'Pívot' || role === 'Ala-pívot'
  return false
}

export const MODES = [
  { id: 'seleccion', name: 'Selección', desc: 'Solo jugadores de un país', icon: '🇦🇷' },
  { id: 'club', name: 'Mi club', desc: 'Los mejores de la historia de tu club', icon: '🏟️' },
  { id: 'libre', name: 'Libre', desc: 'Cualquier jugador, de cualquier país y época', icon: '🌎' },
  { id: 'epoca', name: 'Por época', desc: 'Una década: los 70, los 90, hoy…', icon: '⏳' },
  { id: 'presupuesto', name: 'Presupuesto', desc: 'Cada jugador cuesta. ¿Te alcanza?', icon: '💰' },
]
export const BUDGET = { futbol: 230, basket: 140 }

// Dos desafíos por semana: uno de fútbol y uno de básquet (cambian los lunes)
const CH_FUTBOL = [
  { t: 'El 11 ideal de la Selección', m: 'seleccion', sc: 'Argentina' },
  { t: 'Tu club, toda la historia', m: 'club', sc: '' },
  { t: 'Solo jugadores de los 90', m: 'epoca', sc: '1990' },
  { t: 'El mejor equipo del mundo, sin límites', m: 'libre', sc: '' },
  { t: 'Uruguay: el 11 celeste ideal', m: 'seleccion', sc: 'Uruguay' },
  { t: 'El 11 de los 2000', m: 'epoca', sc: '2000' },
  { t: 'Un 11 de crack con presupuesto', m: 'presupuesto', sc: '' },
  { t: 'Brasil: el jogo bonito ideal', m: 'seleccion', sc: 'Brasil' },
]
const CH_BASKET = [
  { t: 'Los 5 de la Generación Dorada… o mejores', m: 'seleccion', sc: 'Argentina' },
  { t: 'La Liga Nacional de todos los tiempos', m: 'libre', sc: '' },
  { t: 'Quinteto con presupuesto ajustado', m: 'presupuesto', sc: '' },
  { t: 'Tu club de básquet, toda la historia', m: 'club', sc: '' },
  { t: 'El quinteto de los 90', m: 'epoca', sc: '1990' },
  { t: 'El Dream Team ideal', m: 'seleccion', sc: 'EE.UU.' },
]
export function weekly(date = new Date()) {
  const start = new Date(2025, 11, 29) // lunes: el desafío cambia cada lunes
  const wk = Math.floor((date - start) / 6048e5)
  return {
    week: wk + 1,
    futbol: { ...CH_FUTBOL[wk % CH_FUTBOL.length], s: 'futbol' },
    basket: { ...CH_BASKET[wk % CH_BASKET.length], s: 'basket' },
  }
}

// Eventos especiales con fecha (se muestran arriba en el inicio mientras están activos)
export const EVENTS = [
  { id: 'lanzamiento', s: 'futbol', t: 'Semana de estreno: el 11 de tu vida', d: 'Los jugadores que te hicieron hinchar. Sin reglas, de cualquier época.', m: 'libre', sc: '', from: '2026-12-07', to: '2026-12-14' },
  { id: 'anio2026', s: 'futbol', t: 'El 11 del año 2026', d: 'Los que la rompieron este año. ¿A quién no podés dejar afuera?', m: 'epoca', sc: '2020', from: '2026-12-14', to: '2027-01-05' },
  { id: 'fiestas-basket', s: 'basket', t: 'Quinteto de las Fiestas', d: 'Tus 5 de siempre para brindar. Cualquier liga, cualquier época.', m: 'libre', sc: '', from: '2026-12-21', to: '2027-01-05' },
]
export function activeEvents(now = new Date()) {
  const day = new Date(now.getTime() - 3 * 3600e3).toISOString().slice(0, 10)
  return EVENTS.filter(e => e.from <= day && day < e.to)
}
