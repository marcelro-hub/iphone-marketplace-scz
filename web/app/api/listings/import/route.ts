import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { rowsToListings, parseDelimited } from '@/lib/import-rows'
import { upsertListings, supabaseConfigured } from '@/lib/supabase-server'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  if (!supabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase no está configurado.' }, { status: 400 })
  }
  try {
    const form = await req.formData()
    const file = form.get('file') as File | null
    if (!file) return NextResponse.json({ error: 'No se recibió ningún archivo' }, { status: 400 })

    const buf = Buffer.from(await file.arrayBuffer())
    const name = (file.name || '').toLowerCase()

    let rows: Record<string, unknown>[]
    if (name.endsWith('.json')) {
      const parsed = JSON.parse(buf.toString('utf-8'))
      rows = Array.isArray(parsed) ? parsed : (parsed.listings ?? parsed.items ?? parsed.data ?? [])
    } else if (name.endsWith('.csv') || name.endsWith('.txt')) {
      // CSV: parser propio con detección de separador (maneja ; y comas internas)
      rows = parseDelimited(buf.toString('utf-8'))
    } else {
      const wb = XLSX.read(buf, { type: 'buffer' })
      const sheet = wb.Sheets[wb.SheetNames[0]]
      if (!sheet) return NextResponse.json({ error: 'El archivo no tiene hojas' }, { status: 400 })
      rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
    }
    if (!rows.length) return NextResponse.json({ error: 'El archivo está vacío' }, { status: 400 })

    const result = rowsToListings(rows)
    const saved = await upsertListings(result.listings)

    // resumen de categorización
    const withModel = result.listings.filter(l => l.model).length
    const withBattery = result.listings.filter(l => l.battery_health_pct).length
    const withPrice = result.listings.filter(l => l.price !== null && l.price_status === 'ok').length
    const needsReview = result.listings.filter(l => l.needs_review).length

    return NextResponse.json({
      ok: true,
      filas: result.total,
      importados: saved,
      omitidos: result.skipped,
      conModelo: withModel,
      conBateria: withBattery,
      conPrecio: withPrice,
      aRevisar: needsReview,
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error al procesar el archivo' }, { status: 500 })
  }
}
