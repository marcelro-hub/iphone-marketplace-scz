// Cliente REST de Apify para disparar el actor y leer resultados.
// Docs: https://docs.apify.com/api/v2

const BASE = 'https://api.apify.com/v2'

function token(): string {
  const t = process.env.APIFY_TOKEN
  if (!t) throw new Error('Falta APIFY_TOKEN en las variables de entorno')
  return t
}

// Actor por defecto: apify/facebook-marketplace-scraper (formato con ~ para la API)
export function actorId(): string {
  return process.env.APIFY_ACTOR_ID || 'apify~facebook-marketplace-scraper'
}

export type RunStatus =
  | 'READY' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
  | 'TIMING-OUT' | 'TIMED-OUT' | 'ABORTING' | 'ABORTED'

export interface ApifyRun {
  id: string
  status: RunStatus
  defaultDatasetId: string
  startedAt: string
  finishedAt: string | null
}

function mapRun(d: Record<string, unknown>): ApifyRun {
  return {
    id: d.id as string,
    status: d.status as RunStatus,
    defaultDatasetId: d.defaultDatasetId as string,
    startedAt: d.startedAt as string,
    finishedAt: (d.finishedAt as string) ?? null,
  }
}

/** Dispara una nueva ejecución del actor con el input dado. No espera a que termine. */
export async function startRun(input: unknown): Promise<ApifyRun> {
  const res = await fetch(`${BASE}/acts/${actorId()}/runs?token=${token()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`Apify startRun falló (${res.status}): ${txt.slice(0, 300)}`)
  }
  const json = await res.json()
  return mapRun(json.data)
}

/** Consulta el estado de una ejecución. */
export async function getRun(runId: string): Promise<ApifyRun> {
  const res = await fetch(`${BASE}/actor-runs/${runId}?token=${token()}`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Apify getRun falló (${res.status})`)
  const json = await res.json()
  return mapRun(json.data)
}

/** Descarga los items del dataset de una ejecución terminada. */
export async function getDatasetItems(datasetId: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${BASE}/datasets/${datasetId}/items?token=${token()}&clean=true&format=json`, {
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Apify getDatasetItems falló (${res.status})`)
  return res.json()
}
