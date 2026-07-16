import { NextRequest, NextResponse } from 'next/server'
import { getUsdRate, setSetting, supabaseConfigured } from '@/lib/supabase-server'

export async function GET() {
  if (!supabaseConfigured()) return NextResponse.json({ usd_rate: 6.96 })
  const usd_rate = await getUsdRate()
  return NextResponse.json({ usd_rate })
}

export async function POST(req: NextRequest) {
  if (!supabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase no está configurado.' }, { status: 400 })
  }
  try {
    const { usd_rate } = await req.json()
    const n = Number(usd_rate)
    if (isNaN(n) || n <= 0 || n > 100) {
      return NextResponse.json({ error: 'Tipo de cambio inválido' }, { status: 400 })
    }
    await setSetting('usd_rate', String(n))
    return NextResponse.json({ ok: true, usd_rate: n })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 })
  }
}
