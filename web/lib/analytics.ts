import type { Listing } from './types'
import { detectBlocked, detectDamage, detectSimType } from './enrich'
import { normalizeColor } from './colors'

const listingText = (l: Listing) => `${l.title ?? ''} ${l.description ?? ''}`

/** Ciudad derivada del campo location. */
export function cityOf(l: Listing): string {
  const loc = (l.location ?? '').toLowerCase()
  if (/cochabamba|sacaba|quillacollo|sipe sipe|tiquipaya/.test(loc)) return 'Cochabamba'
  if (/santa cruz|montero|la guardia|warnes|el torno|cotoca/.test(loc)) return 'Santa Cruz'
  return 'Santa Cruz' // por defecto (la mayoría de los datos)
}

/** Bloqueado/bypass (usa el campo guardado o lo detecta en vivo). */
export function isBlockedListing(l: Listing): boolean {
  return l.is_blocked || detectBlocked(listingText(l))
}

/** Defectuoso (pantalla/batería cambiada, sin Face ID, liciado, roto…). */
export function isDefectListing(l: Listing): boolean {
  return l.has_damage || detectDamage(listingText(l))
}

export interface DefectRow {
  model: string
  cleanCount: number
  defectCount: number
  cleanAvg: number
  defectAvg: number
  discountPct: number
}
export interface DefectImpactResult {
  rows: DefectRow[]
  overallPct: number | null
  cleanAvg: number
  defectAvg: number
}

/**
 * Impacto de tener un defecto en el precio, comparando precio promedio de
 * equipos limpios vs defectuosos DEL MISMO MODELO (así se aísla el efecto).
 * El % global pondera por modelo (≈ coeficiente de regresión del "defecto").
 */
export function defectImpact(listings: Listing[]): DefectImpactResult {
  const usable = listings.filter(
    l => !isBlockedListing(l) && l.price != null && l.price_status === 'ok' && l.model
  )
  const avg = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) / a.length)

  const byModel = new Map<string, { clean: number[]; defect: number[] }>()
  for (const l of usable) {
    const m = l.model as string
    if (!byModel.has(m)) byModel.set(m, { clean: [], defect: [] })
    const b = byModel.get(m)!
    if (isDefectListing(l)) b.defect.push(l.price as number)
    else b.clean.push(l.price as number)
  }

  const rows: DefectRow[] = []
  for (const [model, b] of byModel) {
    if (!b.clean.length || !b.defect.length) continue
    const cleanAvg = avg(b.clean), defectAvg = avg(b.defect)
    rows.push({
      model, cleanCount: b.clean.length, defectCount: b.defect.length,
      cleanAvg, defectAvg,
      discountPct: Math.round((1 - defectAvg / cleanAvg) * 100),
    })
  }
  rows.sort((a, b) => modelRank(a.model) - modelRank(b.model))

  const wSum = rows.reduce((s, r) => s + r.defectCount, 0)
  const overallPct = wSum ? Math.round(rows.reduce((s, r) => s + r.discountPct * r.defectCount, 0) / wSum) : null

  const allClean = usable.filter(l => !isDefectListing(l)).map(l => l.price as number)
  const allDefect = usable.filter(l => isDefectListing(l)).map(l => l.price as number)

  return {
    rows,
    overallPct,
    cleanAvg: allClean.length ? avg(allClean) : 0,
    defectAvg: allDefect.length ? avg(allDefect) : 0,
  }
}

// Paleta de colores consistente por modelo (usada en scatter y leyendas)
const PALETTE = [
  '#6366f1', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444',
  '#06b6d4', '#84cc16', '#f97316', '#3b82f6', '#d946ef', '#14b8a6',
  '#eab308', '#a855f7', '#22c55e', '#0ea5e9', '#f43f5e', '#64748b',
]

// Orden cronológico oficial (más antiguo → más nuevo). Única fuente de verdad
// para ordenar TODOS los gráficos, selectores y filtros.
export const MODEL_ORDER = [
  'iPhone X','iPhone XS','iPhone XS Max','iPhone XR',
  'iPhone 11','iPhone 11 Pro','iPhone 11 Pro Max',
  'iPhone 12 Mini','iPhone 12','iPhone 12 Pro','iPhone 12 Pro Max',
  'iPhone 13 Mini','iPhone 13','iPhone 13 Pro','iPhone 13 Pro Max',
  'iPhone 14','iPhone 14 Plus','iPhone 14 Pro','iPhone 14 Pro Max',
  'iPhone 15','iPhone 15 Plus','iPhone 15 Pro','iPhone 15 Pro Max',
  'iPhone 16','iPhone 16 Plus','iPhone 16 Pro','iPhone 16 Pro Max',
  'iPhone 17','iPhone 17 Air','iPhone 17 Pro','iPhone 17 Pro Max',
]

// Lista para selectores/filtros (mismo orden cronológico).
export const ALL_MODELS = MODEL_ORDER

/** Posición cronológica de un modelo. Modelos desconocidos / "Sin modelo" van al final. */
export function modelRank(model: string): number {
  const idx = MODEL_ORDER.indexOf(model)
  return idx >= 0 ? idx : MODEL_ORDER.length + 1
}

export function storageLabel(gb: number | null): string {
  if (!gb) return 's/d'
  return gb >= 1024 ? '1TB' : `${gb}GB`
}

/** Clave única de variante = modelo + capacidad. */
export function variantKey(model: string | null, storage: number | null): string {
  return `${model ?? 'Sin modelo'}|${storage ?? 0}`
}

export function variantLabel(model: string | null, storage: number | null): string {
  return `${model ?? 'Sin modelo'} ${storageLabel(storage)}`
}

export function variantShortLabel(model: string | null, storage: number | null): string {
  const m = (model ?? 'Sin modelo').replace('iPhone ', '')
  return `${m} · ${storageLabel(storage)}`
}

/** Orden cronológico por modelo y, dentro del modelo, por capacidad ascendente. */
export function variantRank(model: string | null, storage: number | null): number {
  const mr = model ? modelRank(model) : MODEL_ORDER.length + 1
  const sr = !storage ? 9 : storage >= 1024 ? 5 : storage >= 512 ? 4 : storage >= 256 ? 3 : storage >= 128 ? 2 : 1
  return mr * 10 + sr
}

export function modelColor(model: string): string {
  const idx = MODEL_ORDER.indexOf(model)
  if (idx >= 0) return PALETTE[idx % PALETTE.length]
  // fallback determinista por hash del nombre
  let h = 0
  for (let i = 0; i < model.length; i++) h = (h * 31 + model.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

export interface BatteryDepreciation {
  model: string
  n: number
  slopePer10: number   // cambio de precio (Bs) por cada +10% de batería
  r2: number           // qué tan fuerte es la relación (0-1)
  avgPrice: number
  minBattery: number
  maxBattery: number
}

/**
 * Regresión lineal de precio (y) vs % batería (x), POR MODELO.
 * Solo así se aísla el efecto de la batería del efecto del modelo.
 */
export function batteryDepreciationByModel(listings: Listing[]): BatteryDepreciation[] {
  const byModel = new Map<string, { x: number; y: number }[]>()
  for (const l of listings) {
    if (l.model && l.battery_health_pct != null && l.price != null && l.price_status === 'ok') {
      if (!byModel.has(l.model)) byModel.set(l.model, [])
      byModel.get(l.model)!.push({ x: l.battery_health_pct, y: l.price })
    }
  }

  const out: BatteryDepreciation[] = []
  for (const [model, pts] of byModel) {
    if (pts.length < 4) continue
    // necesitamos variación en la batería para que la pendiente tenga sentido
    const batteries = pts.map(p => p.x)
    const minB = Math.min(...batteries)
    const maxB = Math.max(...batteries)
    if (maxB - minB < 5) continue

    const n = pts.length
    const mx = pts.reduce((s, p) => s + p.x, 0) / n
    const my = pts.reduce((s, p) => s + p.y, 0) / n
    let sxx = 0, sxy = 0, syy = 0
    for (const p of pts) {
      sxx += (p.x - mx) ** 2
      sxy += (p.x - mx) * (p.y - my)
      syy += (p.y - my) ** 2
    }
    if (sxx === 0) continue
    const slope = sxy / sxx
    const r2 = syy === 0 ? 0 : (sxy * sxy) / (sxx * syy)

    out.push({
      model,
      n,
      slopePer10: Math.round(slope * 10),
      r2: Math.round(r2 * 100) / 100,
      avgPrice: Math.round(my),
      minBattery: minB,
      maxBattery: maxB,
    })
  }
  // ordenar cronológicamente por modelo
  return out.sort((a, b) => modelRank(a.model) - modelRank(b.model))
}

export interface ConditionStat {
  condition: string
  label: string
  count: number
}

const CONDITION_LABELS: Record<string, string> = {
  new: 'Nuevo', like_new: 'Como nuevo', good: 'Bueno', fair: 'Con detalles', damaged: 'Dañado',
}

export function conditionDistribution(listings: Listing[]): ConditionStat[] {
  const counts = new Map<string, number>()
  for (const l of listings) {
    if (l.condition) counts.set(l.condition, (counts.get(l.condition) ?? 0) + 1)
  }
  const order = ['new', 'like_new', 'good', 'fair', 'damaged']
  return order
    .filter(c => counts.has(c))
    .map(c => ({ condition: c, label: CONDITION_LABELS[c] ?? c, count: counts.get(c)! }))
}

export interface PriceRange {
  model: string
  min: number
  max: number
  avg: number
  n: number
}

/** Rango de precios (min/avg/max) por modelo — base para un "box plot" simple. */
export function priceRangeByModel(listings: Listing[]): PriceRange[] {
  const byModel = new Map<string, number[]>()
  for (const l of listings) {
    if (l.model && l.price != null && l.price_status === 'ok') {
      if (!byModel.has(l.model)) byModel.set(l.model, [])
      byModel.get(l.model)!.push(l.price)
    }
  }
  const out: PriceRange[] = []
  for (const [model, prices] of byModel) {
    if (prices.length < 2) continue
    out.push({
      model,
      min: Math.min(...prices),
      max: Math.max(...prices),
      avg: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
      n: prices.length,
    })
  }
  return out.sort((a, b) => modelRank(a.model) - modelRank(b.model))
}

// ── Tipo de SIM ──────────────────────────────────────────────────────────────
export interface SimCell { avg: number; n: number }
export interface SimRow { model: string; esim: SimCell; physical: SimCell; dual: SimCell }
export interface SimImpactResult {
  rows: SimRow[]
  overall: { esim: SimCell; physical: SimCell; dual: SimCell }
}

const emptyCell = (): SimCell => ({ avg: 0, n: 0 })
const cellOf = (prices: number[]): SimCell =>
  prices.length ? { avg: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length), n: prices.length } : emptyCell()

export function simTypeImpact(listings: Listing[]): SimImpactResult {
  const usable = listings.filter(l => !isBlockedListing(l) && l.price != null && l.price_status === 'ok' && l.model)
  const simOf = (l: Listing) => detectSimType(listingText(l))

  const all = { esim: [] as number[], physical: [] as number[], dual: [] as number[] }
  const byModel = new Map<string, { esim: number[]; physical: number[]; dual: number[] }>()
  for (const l of usable) {
    const sim = simOf(l)
    if (!sim) continue
    const price = l.price as number
    all[sim].push(price)
    const m = l.model as string
    if (!byModel.has(m)) byModel.set(m, { esim: [], physical: [], dual: [] })
    byModel.get(m)![sim].push(price)
  }

  const rows: SimRow[] = []
  for (const [model, b] of byModel) {
    const present = [b.esim, b.physical, b.dual].filter(a => a.length).length
    if (present < 2) continue // solo modelos con al menos 2 tipos para comparar
    rows.push({ model, esim: cellOf(b.esim), physical: cellOf(b.physical), dual: cellOf(b.dual) })
  }
  rows.sort((a, b) => modelRank(a.model) - modelRank(b.model))

  return {
    rows,
    overall: { esim: cellOf(all.esim), physical: cellOf(all.physical), dual: cellOf(all.dual) },
  }
}

// ── Colores ──────────────────────────────────────────────────────────────────
export function colorPopularity(listings: Listing[]): { color: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const l of listings) {
    if (isBlockedListing(l)) continue
    const c = l.color || normalizeColor(l.model, listingText(l))
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([color, count]) => ({ color, count }))
    .sort((a, b) => b.count - a.count)
}

export function avgAgeDays(listings: Listing[]): number | null {
  const now = Date.now()
  const ages = listings
    .filter(l => l.posted_at)
    .map(l => (now - new Date(l.posted_at as string).getTime()) / 86400000)
    .filter(d => d >= 0 && d < 365)
  if (!ages.length) return null
  return Math.round(ages.reduce((a, b) => a + b, 0) / ages.length)
}
