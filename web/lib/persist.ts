import fs from 'fs'
import path from 'path'
import type { Listing } from './types'

const OUTPUT_DIR = process.env.DATA_DIR || path.join(process.cwd(), '..', 'scraper', 'output')

/**
 * Guarda los listings procesados.
 * Si Supabase está configurado, escribe ahí; si no, a un JSON local (modo dev).
 * (La rama de Supabase se completa en lib/supabase.ts cuando haya credenciales.)
 */
export async function persistListings(listings: Listing[]): Promise<{ saved: number; target: string }> {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
    const { upsertListings } = await import('./supabase-server')
    const saved = await upsertListings(listings)
    return { saved, target: 'supabase' }
  }

  // Fallback local
  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  const file = path.join(OUTPUT_DIR, `apify_button_${ts}.json`)
  const payload = {
    imported_at: new Date().toISOString(),
    source_file: 'apify_button',
    total: listings.length,
    listings,
  }
  fs.writeFileSync(file, JSON.stringify(payload, null, 2), 'utf-8')
  return { saved: listings.length, target: path.basename(file) }
}
