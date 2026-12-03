# Equipazo · Armá tu equipo ideal

App web (React + Vite) para armar tu equipo ideal de **fútbol** y **básquet**: selección, club, libre, por época o con presupuesto. Titulares, suplentes y DT. Compartís una placa en imagen, un link o un desafío para un amigo.

**Datos incluidos (`public/data`):**
- 8.000+ jugadores de fútbol y 3.800+ de básquet (masculino y femenino).
- Selección Argentina histórica completa.
- Planteles 2026 de la Liga Profesional (27 de 30 clubes) y de la Liga Nacional 2026/27 completa.
- Leyendas cargadas a mano, figuras de la LNB y jugadores olímpicos de todo el mundo.
- 3.700+ clubes, incluido el censo argentino: 170 de AFA (de Primera a Promocional) y 162 de básquet (LNB, Liga Argentina, Liga Federal y Liga Femenina).

Los jugadores sin posición conocida funcionan como comodín.

## Publicarlo en Vercel + equipazo.dev.ar (≈15 minutos)

1. **GitHub.** Creá un repo vacío (por ejemplo `equipazo`). Subí esta carpeta:
   `git init && git add . && git commit -m "Equipazo v1" && git branch -M main && git remote add origin https://github.com/TU_USUARIO/equipazo.git && git push -u origin main`
2. **Vercel.** Entrá a vercel.com → *Add New → Project* → importá el repo. Vercel detecta Vite solo (build `npm run build`, salida `dist`). Tocá *Deploy*. Te queda `equipazo.vercel.app`.
3. **Analytics.** En el proyecto de Vercel → *Analytics* → *Enable* (gratis).
4. **Dominio dev.ar.**
   - En Vercel → *Settings → Domains* → agregá `equipazo.dev.ar`. Te muestra un CNAME (normalmente `cname.vercel-dns.com`).
   - En home.dev.ar pedí el subdominio `equipazo` y apuntalo con ese CNAME. Cuando se propague (minutos u horas), Vercel lo verifica y emite el HTTPS.
   - ⚠️ dev.ar pide **reconfirmar cada 90 días** (hay 10 días de gracia). Poné un recordatorio. Si un día se pierde, la app sigue viva en `equipazo.vercel.app`.
5. **Opcional, comunidad (publicar y votar equipos).**
   - Creá un proyecto gratis en supabase.com y ejecutá `supabase/schema.sql` en el *SQL Editor*.
   - En Vercel → *Settings → Environment Variables* cargá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (están en Supabase → *Settings → API*). Redeploy.
   - Sin esto, la pestaña Comunidad dice "Muy pronto" y todo lo demás funciona igual.
6. **Variables opcionales.** `VITE_CONTACT_EMAIL`, `VITE_X_HANDLE`, `VITE_IG_HANDLE` (ver `.env.example`).

## Desarrollo

```bash
npm install
npm run dev     # http://localhost:5173
npm run data    # regenera public/data desde scripts/sources
npm run build
```

## Actualizar datos

- **Fuentes:** todo vive en `scripts/sources` (texto plano y JSON). Editás, corrés `npm run data`, hacés commit y Vercel redeploya solo.
- **Formatos:**
  - `lpf_2026.txt`: `#Club|DT`, después una línea por jugador `Nombre|GK/DF/MF/FW|País`.
  - `lnb_2026_27.txt`: `Club|Jugador|Base/Escolta/Alero/Interno/DT|País`.
  - `ar_clubs.json`: clubes por liga.
- **Automático:** `.github/workflows/datos.yml` corre cada lunes. Si cargás el secreto `API_FOOTBALL_KEY` en GitHub, primero actualiza los planteles de la Liga Profesional.

## Estructura

```
src/App.jsx              Inicio, nuevo equipo, mis equipos, clubes, comunidad, info
src/components/Builder   Cancha, banco, DT, buscador, filtros
src/components/*Sheet    Ficha, comparar, compartir (placa PNG), cargar jugador
src/lib/                 Datos, reglas/formaciones, guardado local y links
scripts/build_data.py    Une todas las fuentes en public/data
supabase/schema.sql      Comunidad opcional
docs/PLAN.md             APIs, mantenimiento, redes y operación autónoma
```
