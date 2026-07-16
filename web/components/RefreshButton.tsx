'use client'
import { useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'

type Phase = 'idle' | 'starting' | 'running' | 'processing' | 'done' | 'error'

export default function RefreshButton() {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>('idle')
  const [msg, setMsg] = useState<string>('')
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const poll = useCallback(async (runId: string, attempt = 0) => {
    // límite ~5 min (60 intentos * 5s)
    if (attempt > 60) {
      setPhase('error')
      setMsg('Tardó demasiado. Revisá Apify directamente.')
      return
    }
    try {
      const res = await fetch(`/api/scrape?runId=${runId}`)
      const data = await res.json()
      if (data.error) { setPhase('error'); setMsg(data.error); return }

      if (data.done) {
        setPhase('done')
        setMsg(`${data.imported} anuncios actualizados`)
        router.refresh()
        setTimeout(() => setPhase('idle'), 4000)
        return
      }

      setPhase('running')
      setMsg(`Apify: ${data.status}...`)
      pollRef.current = setTimeout(() => poll(runId, attempt + 1), 5000)
    } catch {
      setPhase('error')
      setMsg('Error de conexión')
    }
  }, [router])

  const start = useCallback(async () => {
    setPhase('starting')
    setMsg('Iniciando scraping...')
    try {
      const res = await fetch('/api/scrape', { method: 'POST' })
      const data = await res.json()
      if (data.error) { setPhase('error'); setMsg(data.error); return }
      setPhase('running')
      setMsg('Apify corriendo...')
      poll(data.runId)
    } catch {
      setPhase('error')
      setMsg('No se pudo iniciar')
    }
  }, [poll])

  const busy = phase === 'starting' || phase === 'running' || phase === 'processing'

  const color =
    phase === 'done' ? 'bg-emerald-600 hover:bg-emerald-700'
    : phase === 'error' ? 'bg-red-600 hover:bg-red-700'
    : 'bg-indigo-600 hover:bg-indigo-700'

  return (
    <div className="flex items-center gap-2">
      {msg && (
        <span className={`text-xs ${phase === 'error' ? 'text-red-600' : 'text-slate-500'}`}>{msg}</span>
      )}
      <button
        onClick={start}
        disabled={busy}
        className={`inline-flex items-center gap-1.5 ${color} disabled:opacity-70 text-white text-sm font-medium px-3 py-1.5 rounded-lg transition-colors`}
      >
        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
        {busy ? 'Actualizando' : 'Actualizar datos'}
      </button>
    </div>
  )
}
