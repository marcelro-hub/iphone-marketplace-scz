import { NextRequest, NextResponse } from 'next/server'
import { correctPrice, supabaseConfigured } from '@/lib/supabase-server'

export async function POST(req: NextRequest) {
  if (!supabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase no está configurado. La corrección de precios necesita la base de datos.' },
      { status: 400 }
    )
  }
  try {
    const { source_id, price } = await req.json()
    if (!source_id) return NextResponse.json({ error: 'Falta source_id' }, { status: 400 })
    const parsed = price === null || price === '' ? null : Number(price)
    if (parsed !== null && (isNaN(parsed) || parsed < 0)) {
      return NextResponse.json({ error: 'Precio inválido' }, { status: 400 })
    }
    await correctPrice(source_id, parsed)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 })
  }
}
