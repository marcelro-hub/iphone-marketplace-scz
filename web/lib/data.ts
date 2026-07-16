import fs from 'fs'
import path from 'path'
import type { Listing } from './types'

const OUTPUT_DIR =
  process.env.DATA_DIR ||
  path.join(process.cwd(), '..', 'scraper', 'output')

function getLatestFile(): string | null {
  if (!fs.existsSync(OUTPUT_DIR)) return null
  const files = fs
    .readdirSync(OUTPUT_DIR)
    .filter(f => f.endsWith('.json') && !f.startsWith('_'))
    .map(f => ({ name: f, mtime: fs.statSync(path.join(OUTPUT_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
  return files.length ? path.join(OUTPUT_DIR, files[0].name) : null
}

function loadFromFile(): { listings: Listing[]; imported_at: string | null; source_file: string | null } {
  const file = getLatestFile()
  if (!file) return { listings: [], imported_at: null, source_file: null }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8'))
    return {
      listings: raw.listings ?? [],
      imported_at: raw.imported_at ?? null,
      source_file: path.basename(file),
    }
  } catch {
    return { listings: [], imported_at: null, source_file: null }
  }
}

/**
 * Carga los listings: desde Supabase si está configurado, si no desde JSON local.
 */
export async function loadListings(): Promise<{
  listings: Listing[]
  imported_at: string | null
  source_file: string | null
}> {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
    try {
      const { fetchListingsFromDb } = await import('./supabase-server')
      const { listings, imported_at } = await fetchListingsFromDb()
      return { listings, imported_at, source_file: 'supabase' }
    } catch (e) {
      console.error('Supabase falló, usando JSON local:', e)
    }
  }
  return loadFromFile()
}
