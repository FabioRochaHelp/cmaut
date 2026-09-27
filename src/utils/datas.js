import { Timestamp } from '@/banco'

export function hoje() {
  return new Date().toLocaleDateString('sv-SE') // AAAA-MM-DD no fuso local
}

export function fmtData(iso) {
  if (!iso) return '—'
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}

export function fmtTs(ts, comHora = false) {
  if (!ts) return '—'
  const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts)
  return comHora
    ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : d.toLocaleDateString('pt-BR')
}

export function tsFimDoDia(iso) {
  return Timestamp.fromDate(new Date(`${iso}T23:59:59`))
}

export function isoDeTs(ts) {
  return ts && typeof ts.toDate === 'function' ? ts.toDate().toLocaleDateString('sv-SE') : ''
}

export function diasAte(ts) {
  const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts)
  return Math.floor((d - Date.now()) / 86400000)
}

export function minutosEntre(inicio, fim) {
  if (!inicio || !fim) return null
  const [h1, m1] = inicio.split(':').map(Number)
  const [h2, m2] = fim.split(':').map(Number)
  let d = h2 * 60 + m2 - (h1 * 60 + m1)
  if (d < 0) d += 1440
  return d
}

export function fmtMinutos(min) {
  const m = Number(min) || 0
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h} h ${r} min` : `${h} h`
}
