# Equipazo: datos, mantenimiento, redes y operación autónoma

## 1. Conexiones de datos (de dónde traer jugadores)

| Necesidad | Fuente | Costo | Cómo se conecta |
|---|---|---|---|
| Planteles actuales de fútbol argentino (LPF, Nacional) | **API-Football** (api-sports.io) | Gratis 100 pedidos/día; pago desde ≈US$19/mes | `scripts/sync_api_football.py` + secreto `API_FOOTBALL_KEY` en GitHub. Corre los lunes. |
| Fútbol de otras ligas (más datos, más estable) | Sportmonks | ≈€29/mes por 5 ligas | Mismo esquema que API-Football. Solo si crece. |
| NBA (jugadores históricos y actuales) | balldontlie | Gratis 5 pedidos/min; ALL-STAR US$9,99 | Script nuevo que agrega `scripts/sources/nba.json`. |
| Básquet argentino (LNB, Liga Argentina, Federal) | No hay API pública. Sitios de la LNB, CABB y clubes | Gratis | Claude lo releva por web cada inicio de temporada (septiembre/octubre) y en el mercado de pases. |
| Historia, altura, nacimiento | Wikidata/Wikipedia | Gratis | Script de enriquecimiento (fase 2). |
| Jugadores olímpicos de todo el mundo | Olympedia (ya integrado) | Gratis | Se actualiza después de cada Juego Olímpico. |
| Clubes chicos, jugadores del barrio | **Los usuarios** (botón “+ Cargar” y “Sugerir club”) | Gratis | Con Supabase activo llegan a la tabla `suggestions` para aprobar. |

**Aviso API-Football:** los nombres vienen abreviados (“L. Messi”). Antes de pisar planteles, conviene cruzarlos con `/players?team=` para traer el nombre completo y la nacionalidad (son unos 30 pedidos más por semana, entran en el plan gratis).

## 2. Mantenimiento en el tiempo

| Cuándo | Qué | Quién |
|---|---|---|
| Cada lunes | GitHub Action: sync API → `build_data.py` → commit → Vercel redeploya | Automático |
| Cada lunes | Reporte semanal: visitas (Vercel Analytics), equipos publicados, sugerencias pendientes, posts de la semana | Claude (tarea programada) → vos lo leés |
| Mercado de pases (ene/feb y jul/ago) e inicio de temporada LNB | Relevar altas y bajas de LPF y LNB y actualizar `scripts/sources` | Claude, con tu aprobación del cambio |
| Cada 90 días | Reconfirmar `equipazo.dev.ar` en home.dev.ar | **Vos** (recordatorio) |
| A demanda | Aprobar sugerencias de jugadores y clubes, ocultar equipos con contenido ofensivo (`hidden=true`) | Vos, con lista preparada por Claude |

**Costo fijo esperado: $0** (Vercel Hobby, Supabase Free, GitHub, dev.ar). Recién se paga si se activa una API paga o se supera el tráfico gratis.

## 3. Redes: qué cuentas crear

| Red | Usuario sugerido | Para qué | Frecuencia |
|---|---|---|---|
| **X** | @equipazoapp | Build in public, debate futbolero, placas, encuestas “¿quién va de 9?” | 1–2 por día |
| **Instagram** | @equipazo.app | Placas en carrusel, reels de 10 s armando un equipo, historias con encuestas | 4–5 por semana |
| **TikTok** | @equipazo.app | Los mismos reels (fase 2) | 3 por semana |

**Bio sugerida:** “Armá tu equipo ideal ⚽🏀 Selección, club o libre. +11.000 jugadores. Gratis 👉 equipazo.dev.ar”

**Primeras 2 semanas (ideas):**
1. Lanzamiento: “Armamos el 11 ideal de la Selección. ¿Qué cambiás?” con la placa y el link.
2. Generación Dorada vs. el equipo actual de básquet (encuesta).
3. “El 11 histórico de Boca / River / Racing / Independiente / San Lorenzo” (uno por día: cada hinchada comenta).
4. Desafío de la semana (sale solo en la app cada lunes).
5. “Armá el quinteto ideal de tu club de la Liga Nacional”, etiquetando clubes.
6. Hilo de build in public en X: “Hice esta app con IA en una semana”.
7. Repost de las mejores placas de usuarios con #Equipazo.

**Publicidad, con orden de menor a mayor costo:**
1. Orgánico: responder hilos virales de fútbol en X con la placa.
2. Grupos de WhatsApp y foros de hinchas (el link de desafío está pensado para esto).
3. Micro-creadores de fútbol y básquet: canje o ≈$20–50 mil ARS por historia.
4. Ads en Meta: US$5/día durante 7 días, solo cuando haya algo que mostrar (por ejemplo, la comunidad activa).

## 4. Operación autónoma: qué hace Claude y qué aprobás vos

**Conexiones a activar una sola vez:**
- **Metricool** (ya está disponible como conector): conectás ahí tu X e Instagram. Claude programa posts **en modo revisión**: vos los aprobás con un toque desde la app de Metricool y salen solos en el mejor horario.
- **Vercel** (conector disponible): Claude puede ver deploys, errores y analytics.
- **GitHub**: repo del proyecto, para que Claude proponga cambios de datos.

**Flujo semanal (tarea programada, lunes a la mañana):**
1. Claude lee las métricas (Vercel y Metricool) y te manda un reporte corto.
2. Arma los posts de la semana (texto + idea de placa) y los deja **pendientes de aprobación** en Metricool.
3. Si hubo cambios de planteles, prepara la actualización de datos para que la apruebes.

**Lo que siempre pasa por vos:** publicar en redes, gastar plata (ads o APIs pagas), cambios grandes de la app y moderar contenido de usuarios.
