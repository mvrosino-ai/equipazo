// Perfil del usuario: mini encuesta opcional y mail de bienvenida.
import { handler, getUser, sql, send, clip, okSport, firstName } from './_lib.js'

const AGES = ['menor', '18-24', '25-34', '35-44', '45+']
const PROVINCES = ['Buenos Aires', 'CABA', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán', 'Fuera de Argentina']

async function welcome(user) {
  const key = process.env.RESEND_API_KEY
  const from = process.env.MAIL_FROM // ej: "Equipazo <hola@equipazo.dev.ar>"
  if (!key || !from || !user.email) return false
  const name = firstName(user.name)
  const html = `<div style="font-family:system-ui,sans-serif;background:#FFF7EC;padding:24px;color:#221B16">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:18px;padding:28px">
  <h1 style="margin:0 0 8px;font-size:24px">¡Bienvenido/a a Equipazo, ${name}! ⚽🏀</h1>
  <p>Ya tenés tu cuenta: tus equipos quedan guardados y los ves desde cualquier celular.</p>
  <p><b>Tu primer paso:</b> armá tu equipo ideal y desafiá a un amigo. Él arma el suyo sin ver el tuyo y después votan.</p>
  <p style="margin:22px 0"><a href="https://equipazo.dev.ar" style="background:#D7263D;color:#FFF7EC;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:800">Armar mi equipo</a></p>
  <p>Y todos los días: <b>el jugador del día</b>. ¿Lo sacás en menos de 6 intentos?</p>
  <p style="font-size:12px;color:#6b5f57;margin-top:24px">Recibís este mail porque creaste una cuenta en equipazo.dev.ar. <a href="https://equipazo.dev.ar/privacidad.html">Privacidad</a></p>
  </div></div>`
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [user.email], subject: `¡Bienvenido/a a Equipazo, ${name}!`, html }),
    })
    if (!r.ok) console.warn('resend', r.status, (await r.text()).slice(0, 200))
    return r.ok
  } catch (e) { console.warn('resend', e.message); return false }
}

export default handler(async (req, res, body) => {
  const user = await getUser(req)
  if (!user) return send(res, 401, { error: 'Tenés que entrar con tu cuenta' })
  const cur = (await sql.query('select sport, club, province, age, email_ok, skipped, welcomed from profiles where user_id = $1', [user.id]))[0] || null

  if (req.method === 'GET') return send(res, 200, { profile: cur, provinces: PROVINCES, ages: AGES })
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' })

  const skip = !!body.skip
  const age = AGES.includes(body.age) ? body.age : null
  const minor = age === 'menor' // a menores no les guardamos datos personales ni les mandamos mails
  const v = skip || minor
    ? { sport: null, club: null, province: null, email_ok: false }
    : { sport: okSport(body.sport) || null, club: clip(body.club || '', 60).trim() || null, province: PROVINCES.includes(body.province) ? body.province : null, email_ok: !!body.email_ok }
  await sql.query(
    `insert into profiles (user_id, sport, club, province, age, email_ok, skipped) values ($1,$2,$3,$4,$5,$6,$7)
     on conflict (user_id) do update set sport = excluded.sport, club = excluded.club, province = excluded.province,
       age = excluded.age, email_ok = excluded.email_ok, skipped = excluded.skipped, updated_at = now()`,
    [user.id, v.sport, v.club, v.province, skip ? null : age, v.email_ok, skip])
  let welcomed = cur?.welcomed || false
  if (!welcomed && !minor) {
    welcomed = await welcome(user)
    if (welcomed) await sql.query('update profiles set welcomed = true where user_id = $1', [user.id])
  }
  send(res, 200, { ok: true, welcomed })
})
