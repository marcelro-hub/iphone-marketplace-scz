import { createClient } from '@supabase/supabase-js'
import type { Listing } from './types'
import { classifyPrice } from './enrich'

// Cliente con service key — solo en el servidor. Bypassa RLS (puede escribir).
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_KEY
  if (!url || !key) throw new Error('Faltan credenciales de Supabase (server)')
  return createClient(url, key, { auth: { persistSession: false } })
}

export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY)
}

const COLUMNS = [
  'source_id', 'listing_url', 'data_source', 'title', 'description', 'price',
  'price_original', 'price_status', 'currency', 'location', 'image_urls', 'posted_at',
  'is_active', 'is_sold', 'model', 'storage_gb', 'color', 'battery_health_pct',
  'condition', 'is_unlocked', 'has_damage', 'is_blocked', 'parse_confidence', 'needs_review',
  'scraped_at', 'sold_at',
] as const

function toRow(l: Listing): Record<string, unknown> {
  const row: Record<string, unknown> = {}
  for (const c of COLUMNS) row[c] = (l as unknown as Record<string, unknown>)[c] ?? null
  return row
}

/** Lee la lista negra (anuncios eliminados que no deben volver a entrar). */
async function fetchExcluded(): Promise<{ ids: Set<string>; urls: Set<string> }> {
  const db = admin()
  const { data } = await db.from('excluded_listings').select('source_id, listing_url')
  const ids = new Set<string>()
  const urls = new Set<string>()
  for (const e of data ?? []) {
    if (e.source_id) ids.add(String(e.source_id))
    if (e.listing_url) urls.add(e.listing_url)
  }
  return { ids, urls }
}

/** Inserta/actualiza listings por source_id. El trigger registra el histórico. */
export async function upsertListings(listings: Listing[]): Promise<number> {
  if (!listings.length) return 0
  const db = admin()
  const { ids, urls } = await fetchExcluded()
  const rows = listings
    .filter(l => l.source_id && !ids.has(String(l.source_id)) && !urls.has(l.listing_url))
    .map(toRow)
  // chunks de 500 para no pasar límites
  let saved = 0
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500)
    const { error } = await db.from('listings').upsert(chunk, { onConflict: 'source_id' })
    if (error) throw new Error(`Supabase upsert: ${error.message}`)
    saved += chunk.length
  }
  return saved
}

/** Actualiza campos de un anuncio y recalcula el estado del precio. */
export async function updateListing(sourceId: string, fields: Partial<Listing>): Promise<void> {
  const db = admin()
  const update: Record<string, unknown> = {}
  for (const c of COLUMNS) {
    if (c in fields) update[c] = (fields as Record<string, unknown>)[c]
  }
  // recalcular price_status / needs_review si cambió el precio
  if ('price' in fields) {
    const price = fields.price ?? null
    const status = classifyPrice(price, fields.currency || 'BOB', fields.model ?? null)
    update.price_status = status
    update.needs_review = status !== 'ok' || Boolean(fields.is_blocked)
  }
  const { error } = await db.from('listings').update(update).eq('source_id', sourceId)
  if (error) throw new Error(`Supabase updateListing: ${error.message}`)
}

/** Elimina un anuncio y lo agrega a la lista negra para futuros scrapings. */
export async function deleteListing(sourceId: string, reason = 'manual'): Promise<void> {
  const db = admin()
  // traer la URL antes de borrar
  const { data } = await db.from('listings').select('listing_url').eq('source_id', sourceId).single()
  const listing_url = data?.listing_url ?? null

  const { error: insErr } = await db
    .from('excluded_listings')
    .upsert({ source_id: sourceId, listing_url, reason }, { onConflict: 'source_id' })
  if (insErr) throw new Error(`Supabase excluir: ${insErr.message}`)

  const { error: delErr } = await db.from('listings').delete().eq('source_id', sourceId)
  if (delErr) throw new Error(`Supabase eliminar: ${delErr.message}`)
}

/** Corrige manualmente el precio de un anuncio (desde el panel de revisión).
 *  Un precio puesto a mano se considera verificado (queda como 'ok'). */
export async function correctPrice(sourceId: string, price: number | null): Promise<void> {
  const db = admin()
  const { error } = await db
    .from('listings')
    .update({
      price,
      price_status: price === null ? 'unknown' : 'ok',
      needs_review: price === null,
      price_original: null,
    })
    .eq('source_id', sourceId)
  if (error) throw new Error(`Supabase correctPrice: ${error.message}`)
}

export async function getSetting(key: string): Promise<string | null> {
  try {
    const db = admin()
    const { data } = await db.from('settings').select('value').eq('key', key).single()
    return data?.value ?? null
  } catch {
    return null
  }
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = admin()
  const { error } = await db.from('settings').upsert({ key, value }, { onConflict: 'key' })
  if (error) throw new Error(`Supabase setSetting: ${error.message}`)
}

export async function getUsdRate(): Promise<number> {
  const v = await getSetting('usd_rate')
  const n = v ? parseFloat(v) : NaN
  return isNaN(n) || n <= 0 ? 6.96 : n
}

export async function fetchListingsFromDb(): Promise<{ listings: Listing[]; imported_at: string | null }> {
  const db = admin()
  const { data, error } = await db.from('listings').select('*').order('scraped_at', { ascending: false })
  if (error) throw new Error(`Supabase fetch: ${error.message}`)
  const listings = (data ?? []) as unknown as Listing[]
  const imported_at = listings.length ? (listings[0].scraped_at ?? null) : null
  return { listings, imported_at }
}
