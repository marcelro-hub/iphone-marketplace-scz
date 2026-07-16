// Port TypeScript del normalizador de Apify (scraper/importer.py).
import type { Listing } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */

export function extractPriceFromDescription(text: string): { amount: number; currency: string } | null {
  if (!text) return null
  const t = text.toLowerCase()
  const patterns: [RegExp, string | null][] = [
    [/bs\.?\s*([\d,.]+)/, 'BOB'],
    [/([\d,.]+)\s*bs\.?(?!\w)/, 'BOB'],
    [/([\d,.]+)\s*bolivianos?/, 'BOB'],
    [/\$\s*([\d,.]+)/, 'USD'],
    [/usd\s*([\d,.]+)/, 'USD'],
    [/([\d,.]+)\s*usd/, 'USD'],
    [/([\d,.]+)\s*d[oó]lares?/, 'USD'],
    [/precio[:\s]+(\d[\d,.]*)/, null],
    [/vendo\s+(?:en\s+)?([\d,.]+)/, null],
    [/ultimo\s+([\d,.]+)/, null],
    [/^([\d,.]{3,})/, null],
  ]
  const STORAGE_VALUES = [64, 128, 256, 512, 1024]
  for (const [pattern, cur] of patterns) {
    const m = t.match(pattern)
    if (m) {
      // Si el número viene pegado a "gb/tb/giga", es almacenamiento, no precio.
      const after = t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 6)
      if (/^\s*(gb|tb|giga)/.test(after)) continue
      const raw = m[1].replace(/,/g, '').replace(/\./g, '')
      const amount = parseFloat(raw)
      if (isNaN(amount) || amount < 10 || amount > 100_000_000) continue
      // Un valor exacto de capacidad casi nunca es un precio real → ignorar.
      if (STORAGE_VALUES.includes(amount)) continue
      const currency = cur ?? (amount > 500 ? 'BOB' : 'USD')
      return { amount, currency }
    }
  }
  return null
}

function extractSourceId(url: string): string | null {
  const m = (url || '').match(/\/marketplace\/item\/(\d+)/)
  return m ? m[1] : null
}

/** ID del anuncio de Facebook Marketplace desde su URL (para deduplicar). */
export function marketplaceItemId(url: string): string | null {
  return extractSourceId(url)
}

/**
 * Limpia descripciones scrapeadas de Facebook: corta el ruido de "anuncios
 * recomendados" que FB pega al final (después de "See less" o "| BOB1,234 |").
 */
export function cleanDescription(d: string): string {
  if (!d) return ''
  // Cortar en el primer marcador del "grid de recomendados" de FB.
  const markers = [
    /see less/i,
    /\s*\|\s*BOB\s?\d/i,            // "| BOB145,000 | Santa Cruz..."
    /\s*\|\s*Bs\.?\s?\d{1,3}[.,]\d{3}/i, // "| Bs.85.000 | Cochabamba..." (miles)
    /\s*\|\s*FREE\s*\|/i,          // "| FREE | lugar..."
    /\s*\|\s*Gratis\s*\|/i,
    // "| <algo>, C |" o "| <algo>, S |" (Cochabamba/Santa Cruz abreviado)
    /\s*\|[^|]*,\s[CS]\s*\|/,
  ]
  let cut = d.length
  for (const m of markers) {
    const idx = d.search(m)
    if (idx >= 0 && idx < cut) cut = idx
  }
  return d.slice(0, cut).trim()
}

const CONDITION_MAP: Record<string, Listing['condition']> = {
  new: 'new',
  used_like_new: 'like_new',
  used_good: 'good',
  used_fair: 'fair',
  used_poor: 'damaged',
}

/** Normaliza un item del actor apify/facebook-marketplace-scraper (All fields). */
export function normalizeApifyItem(raw: any): Partial<Listing> & { title: string; description: string } {
  let price: number | null = null
  let currency = 'BOB'
  const lp = raw.listingPrice
  if (lp && typeof lp === 'object') {
    const parsed = parseFloat(lp.amount ?? '0')
    price = isNaN(parsed) || parsed === 0 ? null : parsed
    currency = lp.currency || 'BOB'
  } else if (typeof lp === 'number') {
    price = lp || null
  }

  const descField = raw.description
  const description = descField && typeof descField === 'object' ? descField.text || '' : String(descField || '')

  if (price === null) {
    const ext = extractPriceFromDescription(description)
    if (ext) { price = ext.amount; currency = ext.currency }
  }

  const url = raw.itemUrl || raw.url || raw.listingUrl || ''
  let sourceId = String(raw.id || '')
  if (!sourceId) sourceId = extractSourceId(url) || ''

  const title = raw.listingTitle || raw.title || ''

  const imageUrls: string[] = []
  for (const photo of raw.listingPhotos || []) {
    const uri = photo?.image?.uri
    if (uri) imageUrls.push(uri)
  }
  const primaryUri = raw.primaryListingPhoto?.photo_image_url
  if (primaryUri && !imageUrls.includes(primaryUri)) imageUrls.unshift(primaryUri)

  const lt = raw.locationText
  const location = lt && typeof lt === 'object' ? lt.text || 'Santa Cruz de la Sierra' : String(lt || 'Santa Cruz de la Sierra')

  let fbCondition = ''
  for (const attr of raw.listingAttributes || []) {
    if (attr?.attribute_name === 'Condition') fbCondition = attr.value || ''
  }
  const conditionMapped = CONDITION_MAP[fbCondition.toLowerCase()] ?? null

  const isSold = Boolean(raw.isSold)
  const isActive = Boolean(raw.isLive ?? true) && !isSold

  return {
    source_id: sourceId,
    listing_url: url,
    data_source: 'apify_button',
    title,
    description,
    price,
    currency,
    location,
    image_urls: imageUrls,
    posted_at: raw.timestamp ?? null,
    is_active: isActive,
    is_sold: isSold,
    scraped_at: new Date().toISOString(),
    model: null,
    storage_gb: null,
    color: null,
    battery_health_pct: null,
    condition: conditionMapped,
    is_unlocked: null,
    has_damage: false,
    parse_confidence: 0,
    sold_at: null,
  }
}

export function titleOrDescHasIphone(title: string, desc: string): boolean {
  return /iphone/i.test(title || '') || /iphone/i.test(desc || '')
}
