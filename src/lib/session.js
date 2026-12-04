// Estado de la cuenta (login) compartido por toda la app.
import { useEffect, useState } from 'react'
import { currentUser, api, hasAuth, track } from './api.js'
import { store, encodeTeam } from './store.js'

const state = { user: undefined, admin: false }
const subs = new Set()
const emit = () => subs.forEach(f => f({ ...state }))

export function useSession() {
  const [s, set] = useState({ ...state })
  useEffect(() => { subs.add(set); return () => subs.delete(set) }, [])
  return s
}
export const getSession = () => state

export async function initSession() {
  const user = await currentUser()
  state.user = user
  emit()
  if (!user) return
  try {
    const r = await api('teams')
    state.admin = !!r.admin
    emit()
    // primera vez en este dispositivo: sube los equipos guardados localmente
    const cloud = new Set(r.teams.map(t => t.id))
    const local = store.teams().filter(t => !cloud.has(t.id))
    if (local.length) await api('teams', { method: 'POST', body: { teams: local.map(cloudTeam) } })
    store.setCloud(r.teams)
  } catch {}
  try { // primera vez: mini encuesta opcional
    const p = await api('profile')
    if (!p.profile) setTimeout(() => window.dispatchEvent(new CustomEvent('equipazo:survey', { detail: p })), 1200)
  } catch {}
  try {
    if (sessionStorage.getItem('equipazo:login-tracked') !== user.id) { track('login', { step: 'done' }); sessionStorage.setItem('equipazo:login-tracked', user.id) }
  } catch {}
}

export const cloudTeam = t => ({ id: t.id, name: t.name, sport: t.sport, mode: t.mode, scope: t.scope || '', week: t.week ?? null, code: encodeTeam(t) })

export async function saveCloud(t) {
  if (!state.user) return false
  try { await api('teams', { method: 'POST', body: { team: cloudTeam(t) } }); return true } catch { return false }
}
export async function deleteCloud(id) {
  if (!state.user) return
  try { await api('teams', { method: 'DELETE', query: { id } }) } catch {}
}

// Pide login con un motivo; devuelve el usuario si ya está logueado
export function requireLogin(reason, back) {
  if (state.user) return state.user
  window.dispatchEvent(new CustomEvent('equipazo:login', { detail: { reason, back } }))
  return null
}
export const loginAvailable = hasAuth

// Deporte favorito: ordena el inicio, la comunidad y los clubes
const favSubs = new Set()
let fav = (() => { try { return localStorage.getItem('equipazo:fav') || '' } catch { return '' } })()
export const getFav = () => fav
export function setFav(v) {
  fav = v; try { localStorage.setItem('equipazo:fav', v) } catch {}
  track('fav_sport', { s: v }); favSubs.forEach(f => f(v))
}
export function useFav() {
  const [v, set] = useState(fav)
  useEffect(() => { favSubs.add(set); return () => favSubs.delete(set) }, [])
  return v
}
