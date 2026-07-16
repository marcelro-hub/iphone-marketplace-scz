import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { startRun, getRun, getDatasetItems } from '@/lib/apify'
import { normalizeApifyItem, titleOrDescHasIphone } from '@/lib/normalize'
import { enrich } from '@/lib/enrich'
import { persistListings } from '@/lib/persist'
import type { Listing } from '@/lib/types'

export const maxDuration = 60

function loadInput(): unknown {
  if (process.env.APIFY_INPUT) {
    try { return JSON.parse(process.env.APIFY_INPUT) } catch {}
  }
  const file = path.join(process.cwd(), 'apify-input.json')
  const raw = JSON.parse(fs.readFileSync(file, 'utf-8'))
  delete raw._comentario
  return raw
}

// POST: dispara una nueva ejecución del actor. Devuelve runId.
export async function POST() {
  try {
    const run = await startRun(loadInput())
    return NextResponse.json({ runId: run.id, status: run.status })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 })
  }
}

// GET ?runId=xxx : consulta estado; al terminar, procesa y guarda los datos.
export async function GET(req: NextRequest) {
  const runId = req.nextUrl.searchParams.get('runId')
  if (!runId) return NextResponse.json({ error: 'Falta runId' }, { status: 400 })

  try {
    const run = await getRun(runId)

    if (run.status !== 'SUCCEEDED') {
      return NextResponse.json({ status: run.status, done: false })
    }

    const items = await getDatasetItems(run.defaultDatasetId)
    const listings: Listing[] = []
    for (const raw of items) {
      const normalized = normalizeApifyItem(raw)
      const enriched = enrich(normalized)
      if (enriched.model || titleOrDescHasIphone(enriched.title, enriched.description ?? '')) {
        listings.push(enriched)
      }
    }

    const result = await persistListings(listings)
    return NextResponse.json({
      status: run.status,
      done: true,
      processed: items.length,
      imported: listings.length,
      target: result.target,
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 })
  }
}
