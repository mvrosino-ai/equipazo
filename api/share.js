// Página para los links de desafío (/d/ID): muestra la vista previa linda en WhatsApp/X y abre la app.
import { sql, schema, clip } from './_lib.js'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export default async function share(req, res) {
  const id = clip(req.query.id, 20).replace(/[^A-Za-z0-9]/g, '')
  let title = 'Te desafiaron en Equipazo', desc = 'Armá tu equipo ideal y compará con el de tu amigo. ¿Quién arma el mejor?'
  try {
    await schema()
    const c = (await sql.query('select creator_name, title, sport from challenges where id = $1', [id]))[0]
    if (c) {
      title = `${c.creator_name || 'Un amigo'} te desafió en Equipazo`
      desc = `${c.title} · ${c.sport === 'basket' ? 'Básquet' : 'Fútbol'}. Armá el tuyo sin ver el suyo y después comparen. ¿Quién arma el mejor?`
    }
  } catch {}
  const host = `https://${req.headers['x-forwarded-host'] || req.headers.host || 'equipazo.dev.ar'}`
  const to = `/#c=${id}`
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=300')
  res.status(200).send(`<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Equipazo">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${host}/og.png"><meta property="og:url" content="${host}/d/${id}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${host}/og.png">
<meta http-equiv="refresh" content="0;url=${to}">
</head><body style="font-family:sans-serif;background:#FFF7EC;color:#221B16;text-align:center;padding:40px">
<p>${esc(title)}…</p><p><a href="${to}">Abrir el desafío</a></p>
<script>location.replace(${JSON.stringify(to)})</script></body></html>`)
}
