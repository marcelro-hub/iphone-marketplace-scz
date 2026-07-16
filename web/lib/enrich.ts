// Port TypeScript del enricher de Python (scraper/enricher.py).
// Extrae campos estructurados de texto libre en español/inglés.
import type { Listing } from './types'
import { normalizeColor } from './colors'

const MODEL_PATTERNS: [RegExp, string][] = [
  [/iphone\s*17\s*pro\s*max/, 'iPhone 17 Pro Max'],
  [/iphone\s*17\s*pro\b/, 'iPhone 17 Pro'],
  [/iphone\s*17\s*air/, 'iPhone 17 Air'],
  [/iphone\s*17\b/, 'iPhone 17'],
  [/iphone\s*16\s*pro\s*max/, 'iPhone 16 Pro Max'],
  [/iphone\s*16\s*pro\b/, 'iPhone 16 Pro'],
  [/iphone\s*16\s*plus/, 'iPhone 16 Plus'],
  [/iphone\s*16\b/, 'iPhone 16'],
  [/iphone\s*15\s*pro\s*max/, 'iPhone 15 Pro Max'],
  [/iphone\s*15\s*pro\b/, 'iPhone 15 Pro'],
  [/iphone\s*15\s*plus/, 'iPhone 15 Plus'],
  [/iphone\s*15\b/, 'iPhone 15'],
  [/iphone\s*14\s*pro\s*max/, 'iPhone 14 Pro Max'],
  [/iphone\s*14\s*pro\b/, 'iPhone 14 Pro'],
  [/iphone\s*14\s*plus/, 'iPhone 14 Plus'],
  [/iphone\s*14\b/, 'iPhone 14'],
  [/iphone\s*13\s*pro\s*max/, 'iPhone 13 Pro Max'],
  [/iphone\s*13\s*pro\b/, 'iPhone 13 Pro'],
  [/iphone\s*13\s*mini/, 'iPhone 13 Mini'],
  [/iphone\s*13\b/, 'iPhone 13'],
  [/iphone\s*12\s*pro\s*max/, 'iPhone 12 Pro Max'],
  [/iphone\s*12\s*pro\b/, 'iPhone 12 Pro'],
  [/iphone\s*12\s*mini/, 'iPhone 12 Mini'],
  [/iphone\s*12\b/, 'iPhone 12'],
  [/iphone\s*11\s*pro\s*max/, 'iPhone 11 Pro Max'],
  [/iphone\s*11\s*pro\b/, 'iPhone 11 Pro'],
  [/iphone\s*11\b/, 'iPhone 11'],
  [/iphone\s*xs\s*max/, 'iPhone XS Max'],
  [/iphone\s*xs\b/, 'iPhone XS'],
  [/iphone\s*xr\b/, 'iPhone XR'],
  [/iphone\s*x\b/, 'iPhone X'],
]

const STORAGE_PATTERNS: [RegExp, number][] = [
  // con unidad explícita (gb / gigas / g / tb / tera)
  [/1\s*(tb|tera)/, 1024],
  [/512\s*(gb|gigas?|g\b)/, 512],
  [/256\s*(gb|gigas?|g\b)/, 256],
  [/128\s*(gb|gigas?|g\b)/, 128],
  [/64\s*(gb|gigas?|g\b)/, 64],
  // fallback: número de capacidad suelto, no seguido de % ni "bs" (evita batería/precio)
  [/\b(512)\b(?!\s*%)(?!\s*bs)/, 512],
  [/\b(256)\b(?!\s*%)(?!\s*bs)/, 256],
  [/\b(128)\b(?!\s*%)(?!\s*bs)/, 128],
  [/\b(64)\b(?!\s*%)(?!\s*bs)/, 64],
]

// Capacidades de almacenamiento (en GB) — un precio igual a uno de estos suele ser
// el storage puesto por error en el campo precio.
const STORAGE_VALUES = [64, 128, 256, 512, 1024]

// Equipos bloqueados / bypass / sin Face ID: NO sirven para comparar precios.
// (Ojo: NO incluimos "icloud" solo, porque muchos anuncios legítimos lo mencionan.)
// Bloqueado / bypass (inutilizable) — se excluye por completo.
const BLOCKED_PATTERNS = [
  /\bby\s*-?\s*pass\b/, /\bclizado\b/, /\biclizado\b/,
  // \b evita falsos positivos: "desbloqueado" (libre) y "unlocked" NO deben matchear
  /\bbloquead[oa]\b/, /\bbloqueo\b/,
  /icloud\s*(?:bloque|locked)/, /\blocked\b/,
  // "solo wifi" / "a wifi" = no activa señal celular → casi siempre es bypass
  /s[oó]lo\s*(?:a\s+)?wi[\s.\-]?fi/, /s[oó]lo\s+funciona\s+con\s+wi[\s.\-]?fi/,
  /funciona\s+s[oó]lo\s+con\s+wi[\s.\-]?fi/, /[uú]nicamente\s+(?:a\s+|con\s+)?wi[\s.\-]?fi/,
  /\ba\s+wi[\s.\-]?fi\b/,
]

// Precio mínimo realista por modelo (BOB). Debajo de esto = error/sospechoso.
const MODEL_MIN_PRICE: Record<string, number> = {
  'iPhone X': 400, 'iPhone XS': 500, 'iPhone XS Max': 600, 'iPhone XR': 500,
  'iPhone 11': 600, 'iPhone 11 Pro': 900, 'iPhone 11 Pro Max': 1100,
  'iPhone 12 Mini': 900, 'iPhone 12': 1000, 'iPhone 12 Pro': 1500, 'iPhone 12 Pro Max': 1800,
  'iPhone 13 Mini': 1500, 'iPhone 13': 1800, 'iPhone 13 Pro': 2500, 'iPhone 13 Pro Max': 2800,
  'iPhone 14': 2200, 'iPhone 14 Plus': 2500, 'iPhone 14 Pro': 3000, 'iPhone 14 Pro Max': 3500,
  'iPhone 15': 3000, 'iPhone 15 Plus': 3300, 'iPhone 15 Pro': 4000, 'iPhone 15 Pro Max': 4800,
  'iPhone 16': 4000, 'iPhone 16 Plus': 4500, 'iPhone 16 Pro': 5000, 'iPhone 16 Pro Max': 5500,
  'iPhone 17': 6000, 'iPhone 17 Air': 6500, 'iPhone 17 Pro': 7000, 'iPhone 17 Pro Max': 8000,
}

const NEGATIONS = ['nada', 'ninguna', 'ningun', 'ningún', 'sin', 'no', 'nunca', 'cero', 'jamas', 'jamás']

const COLOR_MAP: [RegExp, string][] = [
  [/natural titanium|titanio natural/, 'Natural Titanium'],
  [/white titanium|titanio blanco/, 'White Titanium'],
  [/black titanium|titanio negro/, 'Black Titanium'],
  [/blue titanium|titanio azul/, 'Blue Titanium'],
  [/desert titanium/, 'Desert Titanium'],
  [/teal/, 'Teal'],
  [/ultramarine/, 'Ultramarine'],
  [/sierra blue/, 'Sierra Blue'],
  [/pacific blue/, 'Pacific Blue'],
  [/alpine green/, 'Alpine Green'],
  [/midnight|medianoche/, 'Midnight'],
  [/starlight|luz estelar/, 'Starlight'],
  [/deep purple/, 'Deep Purple'],
  [/space black/, 'Space Black'],
  [/space gr[ae]y|gris espacial/, 'Space Gray'],
  [/product red|rojo/, 'Product Red'],
  [/\bred\b/, 'Product Red'],
  [/gold|dorado/, 'Gold'],
  [/silver|plateado/, 'Silver'],
  [/green|verde/, 'Green'],
  [/purple|morado|violeta/, 'Purple'],
  [/pink|rosa/, 'Pink'],
  [/blue|azul/, 'Blue'],
  [/negro/, 'Black'],
  [/blanco/, 'White'],
]

const CONDITION_PATTERNS: [string, RegExp[]][] = [
  ['new', [/nuevo\b/, /en caja/, /sin abrir/, /sellado/, /brand new/, /sealed/]],
  ['like_new', [/como nuevo/, /excelente estado/, /estado excelente/, /perfecto estado/, /impecable/, /10\/10/, /like new/]],
  ['good', [/buen estado/, /estado bueno/, /bien cuidado/, /good condition/, /8\/10/, /9\/10/, /usado/]],
  ['fair', [/detalle/, /ray[óo]n/, /peque[ñn]o golpe/, /marca/, /scratche/, /fair condition/, /7\/10/, /6\/10/]],
  ['damaged', [/pantalla rota/, /roto/, /quebrado/, /rajado/, /cracked/, /broken/, /para piezas/, /for parts/]],
]

const UNLOCKED_KEYWORDS = [
  /libre de registro/, /liberado/, /desbloqueado/, /sin chip/, /libre operadora/,
  /libre de carrier/, /unlocked/, /factory unlocked/, /internacional/, /inter\b/,
]
const LOCKED_CARRIERS = [
  /entel/, /movistar/, /claro/, /wom/, /personal/, /telcel/, /tigo/, /at&t/,
  /t-mobile/, /verizon/, /sprint/, /rogers/, /bloqueado/, /locked/,
]
const DAMAGE_KEYWORDS = [
  /roto/, /quebrado/, /rajado/, /cracked/, /broken/, /pantalla rota/, /vidrio roto/,
  /golpe/, /abollo/, /no prende/, /no enciende/, /no funciona/, /para piezas/,
  /face id da[ñn]ado/, /touch da[ñn]ado/,
]

const norm = (t: string) => t.toLowerCase().trim()

export function detectModel(text: string): string | null {
  const t = norm(text)
  for (const [re, model] of MODEL_PATTERNS) if (re.test(t)) return model
  return null
}
export function detectStorage(text: string): number | null {
  const t = norm(text)
  for (const [re, gb] of STORAGE_PATTERNS) if (re.test(t)) return gb
  return null
}
export function detectColor(text: string): string | null {
  const t = norm(text)
  for (const [re, color] of COLOR_MAP) if (re.test(t)) return color
  return null
}
export function detectBattery(text: string): number | null {
  const t = norm(text)
  const patterns = [
    /bater[íi]a\b[^0-9]{0,10}(\d{2,3})\s*%/,
    /bat(?:tery)?\s*(?:health|salud)?\s*[:\-]?\s*(\d{2,3})\s*%/,
    /(\d{2,3})\s*%\s*(?:de\s+)?bater[íi]a/,
    /(\d{2,3})\s*%\s*bat(?:tery)?/,
    /capacidad\s+de\s+bater[íi]a\b[^0-9]{0,10}(\d{2,3})\s*%/,
    // "batería" con palabras de por medio: "batería cambiada ... al 89%"
    /bater[íi]a[^%]{0,40}?(\d{2,3})\s*%/,
    // sin signo %: "bateria 88", "salud de bateria 90", "bat 87"
    /bater[íi]a\b[^0-9]{0,10}(\d{2,3})\b/,
    /bat(?:tery)?\s*(?:health|salud)?\s*[:\-]?\s*(\d{2,3})\b/,
  ]
  for (const p of patterns) {
    const m = t.match(p)
    if (m) {
      const val = parseInt(m[1], 10)
      if (val >= 50 && val <= 100) return val
    }
  }
  return null
}
export function detectCondition(text: string): string | null {
  const t = norm(text)
  for (const [cond, patterns] of CONDITION_PATTERNS) {
    for (const p of patterns) if (p.test(t)) return cond
  }
  return null
}
export function detectUnlocked(text: string): boolean | null {
  const t = norm(text)
  for (const p of UNLOCKED_KEYWORDS) if (p.test(t)) return true
  for (const p of LOCKED_CARRIERS) if (p.test(t)) return false
  return null
}
// Etiquetas legibles de cada defecto (con su patrón y si admite negación).
const DEFECT_LABELS: [string, RegExp, boolean][] = [
  ['Pantalla cambiada', /pantalla\s+cambiada|display\s+cambiad/, true],
  ['Batería cambiada', /(?:bater[íi]a|pila)\s+cambiada/, true],
  ['Pieza cambiada', /(?:pieza[s]?|m[óo]dulo)\s+cambiad|cambiad[oa]\s+por\s+otra/, true],
  ['Sin Face ID', /sin\s*face\s*id|sin\s*faceid|face id da[ñn]ad/, false],
  ['Liciado', /liciad[oa]/, false],
  ['Pantalla rota', /pantalla rota|vidrio roto|rajado|cracked/, false],
  ['No funciona', /no prende|no enciende|no funciona|para piezas/, false],
  ['Roto/golpe', /\broto\b|quebrado|broken|golpe|abollo/, false],
]

function isNegated(t: string, idx: number): boolean {
  const before = t.slice(Math.max(0, idx - 22), idx)
  return NEGATIONS.some(n => new RegExp(`\\b${n}\\b[^.]{0,14}$`).test(before))
}

/** Lista de defectos detectados (ej: ["Pantalla cambiada", "Batería cambiada"]). */
export function defectReasons(text: string): string[] {
  const t = norm(text)
  const out: string[] = []
  for (const [label, re, negatable] of DEFECT_LABELS) {
    const g = new RegExp(re.source, 'g')
    let m: RegExpExecArray | null
    while ((m = g.exec(t)) !== null) {
      if (!negatable || !isNegated(t, m.index)) { out.push(label); break }
    }
  }
  return out
}

/** Defecto/daño: pantalla o batería cambiada, sin Face ID, liciado, roto, etc.
 *  Maneja negaciones: "ninguna pieza cambiada" / "nada cambiado" = limpio. */
export function detectDamage(text: string): boolean {
  return defectReasons(text).length > 0
}

/** Tipo de SIM: 'esim', 'physical' (chip físico), 'dual' (híbrido) o null. */
export function detectSimType(text: string): 'esim' | 'physical' | 'dual' | null {
  const t = norm(text)
  const esim = /\be-?\s?sim\b/.test(t)
  const physical = /\bchip\b|sim\s*f[íi]sic[oa]|chip\s*f[íi]sico|lee\s*(?:las\s*)?(?:3|tres)\s*l[íi]neas|\b3\s*l[íi]neas\b|lee\s*chip/.test(t)
  const dual = /\bdual\b|h[íi]brid|doble\s*sim/.test(t) || (esim && physical)
  if (dual) return 'dual'
  if (esim) return 'esim'
  if (physical) return 'physical'
  return null
}

export const SIM_LABELS: Record<string, string> = {
  esim: 'eSIM', physical: 'Chip físico', dual: 'Híbrido',
}

/** True si el equipo está bloqueado / bypass. Maneja negaciones:
 *  "nada de bypass" / "sin bypass" / "no bloqueado" = NO bloqueado. */
export function detectBlocked(text: string): boolean {
  const t = norm(text)
  for (const p of BLOCKED_PATTERNS) {
    const re = new RegExp(p.source, 'g')
    let m: RegExpExecArray | null
    while ((m = re.exec(t)) !== null) {
      const before = t.slice(Math.max(0, m.index - 22), m.index)
      const negated = NEGATIONS.some(n => new RegExp(`\\b${n}\\b[^.]{0,14}$`).test(before))
      if (!negated) return true
    }
  }
  return false
}

export function classifyPrice(
  price: number | null,
  currency = 'BOB',
  model: string | null = null,
  usdRate = 6.96,
): 'ok' | 'unknown' | 'suspicious' {
  if (price === null || price === 0) return 'unknown'
  const amountBob = currency === 'BOB' ? price : price * usdRate
  // Piso realista por modelo (o 500 Bs genérico). Debajo de eso = revisar.
  const floor = (model && MODEL_MIN_PRICE[model]) || 500
  if (amountBob < floor) return 'suspicious'
  if (amountBob > 65000) return 'suspicious'
  // Precio igual a una capacidad de almacenamiento (storage puesto como precio).
  if (currency === 'BOB' && STORAGE_VALUES.includes(price)) return 'suspicious'
  const s = String(Math.trunc(price))
  if (s.length >= 4 && new Set(s).size === 1) return 'suspicious'
  if (/^9+$/.test(s) && s.length >= 4) return 'suspicious'
  if (/^1(0+)$/.test(s) && s.length >= 7) return 'suspicious'
  if ([123456, 1234567, 12345678, 111111, 222222, 333333].includes(price)) return 'suspicious'
  return 'ok'
}

function calculateConfidence(l: Partial<Listing>): number {
  const weights: [keyof Listing, number][] = [
    ['model', 0.3], ['price', 0.15], ['storage_gb', 0.15],
    ['battery_health_pct', 0.15], ['color', 0.1], ['condition', 0.15],
  ]
  let score = 0
  for (const [field, w] of weights) {
    const val = l[field]
    if (val !== null && val !== undefined) {
      if (field === 'price' && l.price_status !== 'ok') continue
      score += w
    }
  }
  return Math.round(score * 100) / 100
}

/** Enriquece un listing normalizado. Equivalente a enrich() de Python. */
export function enrich(listing: Partial<Listing> & { title?: string; description?: string | null }): Listing {
  const combined = `${listing.title ?? ''} ${listing.description ?? ''}`
  const l = listing as Listing

  l.model = l.model || detectModel(combined)
  l.storage_gb = l.storage_gb || detectStorage(combined)
  l.color = l.color || normalizeColor(l.model, combined) || detectColor(combined)
  l.battery_health_pct = l.battery_health_pct || detectBattery(combined)
  l.condition = (l.condition || detectCondition(combined)) as Listing['condition']
  if (l.is_unlocked === null || l.is_unlocked === undefined) l.is_unlocked = detectUnlocked(combined)
  l.has_damage = detectDamage(combined)
  // Un equipo defectuoso no puede figurar como "nuevo/como nuevo/bueno": piso "con detalles".
  if (l.has_damage && (!l.condition || ['new', 'like_new', 'good'].includes(l.condition))) {
    l.condition = 'fair'
  }

  l.price_status = classifyPrice(l.price ?? null, l.currency || 'BOB', l.model)
  if (l.price_status === 'suspicious') {
    l.price_original = l.price ?? null
    l.price = null
  } else if (l.price_status === 'unknown') {
    l.price = null
  }

  l.is_blocked = detectBlocked(combined)

  l.parse_confidence = calculateConfidence(l)
  // Necesita revisión si el precio no es válido O si está bloqueado/bypass.
  l.needs_review = l.price_status !== 'ok' || l.is_blocked
  return l
}
