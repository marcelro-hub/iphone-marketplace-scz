import { NextRequest, NextResponse } from 'next/server'
import { updateListing, supabaseConfigured } from '@/lib/supabase-server'
import type { Listing } from '@/lib/types'

export async function POST(req: NextRequest) {
  if (!supabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase no está configurado.' }, { status: 400 })
  }
  try {
    const b = await req.json()
    if (!b.source_id) return NextResponse.json({ error: 'Falta source_id' }, { status: 400 })

    const fields: Partial<Listing> = {
      title: b.title?.trim() || undefined,
      description: b.description ?? undefined,
      price: b.price !== '' && b.price != null ? Number(b.price) : null,
      currency: b.currency || 'BOB',
      model: b.model || null,
      storage_gb: b.storage_gb ? Number(b.storage_gb) : null,
      color: b.color?.trim() || null,
      battery_health_pct: b.battery_health_pct ? Number(b.battery_health_pct) : null,
      condition: b.condition || null,
      listing_url: b.listing_url?.trim() || undefined,
      is_blocked: Boolean(b.is_blocked),
    }

    await updateListing(b.source_id, fields)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 })
  }
}
