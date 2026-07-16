'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Pencil, Trash2 } from 'lucide-react'
import type { Listing } from '@/lib/types'
import { ALL_MODELS } from '@/lib/analytics'
import { defectReasons, detectBlocked, detectSimType, SIM_LABELS } from '@/lib/enrich'
import { normalizeColor } from '@/lib/colors'

const CONDITIONS: Record<string, string> = {
  new: 'Nuevo', like_new: 'Como nuevo', good: 'Bueno', fair: 'Con detalles', damaged: 'Dañado'
}

function StatusBadges({ l }: { l: Listing }) {
  const text = `${l.title ?? ''} ${l.description ?? ''}`
  const blocked = l.is_blocked || detectBlocked(text)
  const defects = defectReasons(text)
  const sim = detectSimType(text)
  const color = l.color || normalizeColor(l.model, text)
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {color && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{color}</span>}
      {sim && <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-700">{SIM_LABELS[sim]}</span>}
      {blocked && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">Bloqueado/bypass</span>}
      {!blocked && defects.map(d => (
        <span key={d} className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-medium">{d}</span>
      ))}
    </div>
  )
}

export default function ListingsPage() {
  const [listings, setListings] = useState<Listing[]>([])
  const [model, setModel] = useState('')
  const [search, setSearch] = useState('')
  const [onlyWithPrice, setOnlyWithPrice] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)

  function load() {
    fetch('/api/listings').then(r => r.json()).then(d => setListings(d.listings ?? []))
  }
  useEffect(() => { load() }, [])

  async function remove(sourceId: string, title: string) {
    if (!confirm(`¿Eliminar "${title}"?\n\nSe excluirá de los cálculos y no volverá a aparecer en futuros scrapings.`)) return
    setDeleting(sourceId)
    try {
      const res = await fetch('/api/listings/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_id: sourceId }),
      })
      const data = await res.json()
      if (data.error) { alert(data.error); return }
      setListings(ls => ls.filter(l => l.source_id !== sourceId))
    } catch {
      alert('Error al eliminar')
    } finally {
      setDeleting(null)
    }
  }

  const filtered = listings.filter(l => {
    if (model && l.model !== model) return false
    if (onlyWithPrice && (l.price === null || l.price_status !== 'ok')) return false
    if (search && !l.title.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Anuncios</h1>

      <div className="flex flex-wrap gap-3">
        <input
          type="text" placeholder="Buscar en título..."
          value={search} onChange={e => setSearch(e.target.value)}
          className="border border-slate-200 rounded-lg px-3 py-2 text-sm w-56 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <select
          value={model} onChange={e => setModel(e.target.value)}
          className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todos los modelos</option>
          {ALL_MODELS.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
          <input type="checkbox" checked={onlyWithPrice} onChange={e => setOnlyWithPrice(e.target.checked)}
            className="rounded" />
          Solo con precio
        </label>
        <span className="text-sm text-slate-400 self-center">{filtered.length} anuncios</span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="text-left py-3 px-4 text-xs font-medium text-slate-500">Título</th>
                <th className="text-left py-3 px-4 text-xs font-medium text-slate-500">Modelo</th>
                <th className="text-right py-3 px-4 text-xs font-medium text-slate-500">Precio</th>
                <th className="text-right py-3 px-4 text-xs font-medium text-slate-500">Batería</th>
                <th className="text-left py-3 px-4 text-xs font-medium text-slate-500">Condición</th>
                <th className="text-left py-3 px-4 text-xs font-medium text-slate-500">Storage</th>
                <th className="py-3 px-4 text-xs font-medium text-slate-500">Link</th>
                <th className="py-3 px-4 text-xs font-medium text-slate-500">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(l => (
                <tr key={l.source_id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-2.5 px-4 max-w-[220px] text-slate-700">
                    <div className="truncate">{l.title}</div>
                    <StatusBadges l={l} />
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{l.model ?? <span className="text-slate-300">—</span>}</td>
                  <td className="py-2.5 px-4 text-right font-semibold">
                    {l.price !== null && l.price_status === 'ok'
                      ? <span className="text-indigo-600">{l.price.toLocaleString()}</span>
                      : <span className="text-amber-500 text-xs">{l.price_status === 'suspicious' ? 'Sospechoso' : 'Sin precio'}</span>
                    }
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {l.battery_health_pct
                      ? <span className={l.battery_health_pct >= 85 ? 'text-emerald-600 font-medium' : l.battery_health_pct >= 75 ? 'text-amber-600' : 'text-red-500'}>
                          {l.battery_health_pct}%
                        </span>
                      : <span className="text-slate-300">—</span>
                    }
                  </td>
                  <td className="py-2.5 px-4 text-slate-500 text-xs">
                    {l.condition ? CONDITIONS[l.condition] ?? l.condition : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500 text-xs">
                    {l.storage_gb ? `${l.storage_gb} GB` : '—'}
                  </td>
                  <td className="py-2.5 px-4">
                    {l.listing_url
                      ? <a href={l.listing_url} target="_blank" rel="noopener noreferrer"
                          className="text-indigo-600 hover:underline text-xs">Ver →</a>
                      : <span className="text-slate-300 text-xs">—</span>}
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <Link href={`/agregar?id=${encodeURIComponent(l.source_id)}`}
                        className="p-1.5 rounded-md text-slate-500 hover:bg-indigo-50 hover:text-indigo-600" title="Editar">
                        <Pencil className="w-3.5 h-3.5" />
                      </Link>
                      <button onClick={() => remove(l.source_id, l.title)} disabled={deleting === l.source_id}
                        className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40" title="Eliminar">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
