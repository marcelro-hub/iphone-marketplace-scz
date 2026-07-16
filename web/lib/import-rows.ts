import { enrich } from './enrich'
import { extractPriceFromDescription, marketplaceItemId, cleanDescription } from './normalize'
import type { Listing } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */

// Busca un campo en la fila probando varios nombres de columna (flexible).
function getField(row: Record<string, any>, names: string[]): string {
  const keys = Object.keys(row)
  for (const name of names) {
    const k = keys.find(key => key.toLowerCase().trim() === name)
    if (k != null) {
      const v = row[k]
      if (v != null && String(v).trim() !== '') return String(v).trim()
    }
  }
  return ''
}

function parsePrice(raw: string): { price: number | null; currency: string } {
  if (!raw) return { price: null, currency: 'BOB' }
  const lower = raw.toLowerCase()
  const currency = /\$|usd|d[oó]lar/.test(lower) ? 'USD' : 'BOB'
  let s = raw.replace(/[^\d.,]/g, '')          // dejar dígitos y separadores
  s = s.replace(/[.,]\d{2}$/, '')              // quitar centavos ".00" / ",50"
  s = s.replace(/[.,]/g, '')                   // quitar separadores de miles
  if (!s) return { price: null, currency }
  const n = parseInt(s, 10)
  return { price: isNaN(n) || n === 0 ? null : n, currency }
}

// hash simple y estable para generar un source_id idempotente por fila
function hashRow(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(36)
}

const TITLE_COLS = ['titulo', 'title', 'nombre', 'producto', 'articulo', 'item']
const DESC_COLS = ['descripcion', 'description', 'desc', 'detalle', 'detalles', 'body', 'texto', 'contenido']
const PRICE_COLS = ['precio', 'price', 'valor', 'monto', 'costo', 'importe']
const URL_COLS = ['url', 'link', 'enlace', 'listing_url', 'listing url', 'direccion', 'anuncio']
const CITY_COLS = ['location city', 'ciudad', 'city', 'location', 'ubicacion', 'ubicación']

export interface ImportResult {
  total: number
  imported: number
  skipped: number
  listings: Listing[]
}

/** Parser de CSV/texto con detección automática de separador (, ; o tab) y comillas. */
export function parseDelimited(text: string): Record<string, string>[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim() !== '')
  if (!lines.length) return []

  const header = lines[0]
  const counts: [string, number][] = [
    [',', (header.match(/,/g) || []).length],
    [';', (header.match(/;/g) || []).length],
    ['\t', (header.match(/\t/g) || []).length],
  ]
  const delim = counts.sort((a, b) => b[1] - a[1])[0][0]

  const parseLine = (line: string): string[] => {
    const out: string[] = []
    let cur = '', q = false
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (q) {
        if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++ } else q = false }
        else cur += c
      } else {
        if (c === '"') q = true
        else if (c === delim) { out.push(cur); cur = '' }
        else cur += c
      }
    }
    out.push(cur)
    return out
  }

  const headers = parseLine(header).map(h => h.trim())
  return lines.slice(1).map(line => {
    const cells = parseLine(line)
    const obj: Record<string, string> = {}
    headers.forEach((h, i) => { obj[h] = (cells[i] ?? '').trim() })
    return obj
  })
}

/** Convierte filas crudas (de Excel/CSV) en listings limpios y categorizados. */
export function rowsToListings(rows: Record<string, any>[]): ImportResult {
  const listings: Listing[] = []
  let skipped = 0
  const now = new Date().toISOString()

  for (const row of rows) {
    const title = getField(row, TITLE_COLS)
    const rawDesc = getField(row, DESC_COLS)
    const description = cleanDescription(rawDesc)
    const priceRaw = getField(row, PRICE_COLS)
    const url = getField(row, URL_COLS)
    const cityRaw = getField(row, CITY_COLS)

    if (!title && !description) { skipped++; continue }

    // solo iPhones
    const combined = `${title} ${description}`
    if (!/iphone/i.test(combined)) { skipped++; continue }

    let { price, currency } = parsePrice(priceRaw)
    if (price === null && description) {
      const ext = extractPriceFromDescription(description)
      if (ext) { price = ext.amount; currency = ext.currency }
    }

    // Dedup por URL: si la URL tiene el ID del anuncio de FB, lo usamos como
    // source_id (mismo URL = mismo registro). Si no, hash del contenido.
    const itemId = marketplaceItemId(url)
    const source_id = itemId ?? `excel_${hashRow(`${title}|${priceRaw}|${description}`)}`

    const base: Partial<Listing> & { title: string; description: string } = {
      source_id,
      listing_url: url || '',
      data_source: 'import_excel',
      title,
      description,
      price,
      currency,
      location: cityRaw || 'Santa Cruz de la Sierra',
      image_urls: [],
      posted_at: now,
      is_active: true,
      is_sold: false,
      scraped_at: now,
      model: null,
      storage_gb: null,
      color: null,
      battery_health_pct: null,
      condition: null,
      is_unlocked: null,
      has_damage: false,
      parse_confidence: 0,
      sold_at: null,
    }

    listings.push(enrich(base))
  }

  return { total: rows.length, imported: listings.length, skipped, listings }
}
