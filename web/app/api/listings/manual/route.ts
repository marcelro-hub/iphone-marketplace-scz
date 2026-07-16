import { NextRequest, NextResponse } from 'next/server'
import { enrich } from '@/lib/enrich'
import { marketplaceItemId } from '@/lib/normalize'
import { upsertListings, supabaseConfigured } from '@/lib/supabase-server'
import type { Listing } from '@/lib/types'

export async function POST(req: NextRequest) {
  if (!supabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase no está configurado. Agregar anuncios necesita la base de datos.' },
      { status: 400 }
    )
  }
  try {
    const b = await req.json()

    if (!b.model && !b.title) {
      return NextResponse.json({ error: 'Indicá al menos el modelo o un título' }, { status: 400 })
    }

    const now = new Date().toISOString()
    const storage = b.storage_gb ? Number(b.storage_gb) : null
    const title =
      b.title?.trim() ||
      `${b.model ?? 'iPhone'}${storage ? ` ${storage}GB` : ''}${b.color ? ` ${b.color}` : ''}`.trim()

    // Dedup por URL: si pegan el link de FB, usamos su ID como source_id
    // (mismo anuncio = se actualiza, no se duplica).
    const url = b.listing_url?.trim() || ''
    const itemId = marketplaceItemId(url)

    const base: Partial<Listing> & { title: string; description: string } = {
      source_id: itemId ?? `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      listing_url: url,
      data_source: 'manual',
      title,
      description: b.description?.trim() || '',
      price: b.price !== '' && b.price != null ? Number(b.price) : null,
      currency: b.currency || 'BOB',
      location: b.location?.trim() || 'Santa Cruz de la Sierra',
      image_urls: [],
      posted_at: now,
      is_active: true,
      is_sold: false,
      scraped_at: now,
      model: b.model || null,
      storage_gb: storage,
      color: b.color?.trim() || null,
      battery_health_pct: b.battery_health_pct ? Number(b.battery_health_pct) : null,
      condition: b.condition || null,
      is_unlocked: null,
      has_damage: false,
      parse_confidence: 0,
      sold_at: null,
    }

    // enrich completa lo que falte desde el texto y clasifica el precio
    const enriched = enrich(base)
    await upsertListings([enriched])

    return NextResponse.json({ ok: true, model: enriched.model, price_status: enriched.price_status })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 })
  }
}
