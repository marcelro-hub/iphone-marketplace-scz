import { NextRequest, NextResponse } from 'next/server'
import { deleteListing, supabaseConfigured } from '@/lib/supabase-server'

export async function POST(req: NextRequest) {
  if (!supabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase no está configurado.' }, { status: 400 })
  }
  try {
    const { source_id } = await req.json()
    if (!source_id) return NextResponse.json({ error: 'Falta source_id' }, { status: 400 })
    await deleteListing(source_id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 })
  }
}
