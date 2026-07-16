'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ConfigPage() {
  const router = useRouter()
  const [rate, setRate] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then(d => setRate(String(d.usd_rate ?? '')))
  }, [])

  async function save() {
    setSaving(true); setMsg(null)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usd_rate: Number(rate) }),
      })
      const data = await res.json()
      if (data.error) { setMsg({ type: 'error', text: data.error }); setSaving(false); return }
      setMsg({ type: 'ok', text: 'Tipo de cambio guardado.' })
      router.refresh()
    } catch {
      setMsg({ type: 'error', text: 'Error de conexión' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-lg mx-auto space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Configuración</h1>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de cambio USD → Bs</label>
          <p className="text-xs text-slate-400 mb-2">
            Los anuncios en dólares se convierten a bolivianos con este valor para los cálculos y gráficos.
          </p>
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-500">1 USD =</span>
            <input
              type="number" step="0.01" value={rate} onChange={e => setRate(e.target.value)}
              className="w-28 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <span className="text-sm text-slate-500">Bs</span>
          </div>
        </div>

        {msg && (
          <div className={`text-sm rounded-lg px-3 py-2 ${msg.type === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
            {msg.text}
          </div>
        )}

        <button onClick={save} disabled={saving || !rate}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium px-5 py-2 rounded-lg">
          {saving ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
    </div>
  )
}
