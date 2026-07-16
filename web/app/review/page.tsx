'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Pencil, Trash2 } from 'lucide-react'
import type { Listing } from '@/lib/types'
import { detectBlocked } from '@/lib/enrich'

function PriceCorrector({ sourceId, onSaved }: { sourceId: string; onSaved: () => void }) {
  const [val, setVal] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function save() {
    if (!val) return
    setSaving(true); setErr('')
    try {
      const res = await fetch('/api/correct-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_id: sourceId, price: Number(val) }),
      })
      const data = await res.json()
      if (data.error) { setErr(data.error); setSaving(false); return }
      onSaved()
    } catch {
      setErr('Error'); setSaving(false)
    }
  }

  return (
    <div className="flex items-center gap-1">
      <input
        type="number" placeholder="Bs real" value={val}
        onChange={e => setVal(e.target.value)}
        className="w-20 border border-slate-200 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
      />
      <button
        onClick={save} disabled={saving || !val}
        className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs px-2 py-1 rounded"
      >
        {saving ? '...' : 'OK'}
      </button>
      {err && <span className="text-[10px] text-red-500 max-w-[100px]">{err}</span>}
    </div>
  )
}

export default function ReviewPage() {
  const [listings, setListings] = useState<Listing[]>([])

  function load() {
    fetch('/api/listings').then(r => r.json()).then(d => {
      const needs = (d.listings ?? []).filter((l: Listing) => l.needs_review)
      setListings(needs)
    })
  }

  useEffect(() => { load() }, [])

  async function remove(sourceId: string, title: string) {
    if (!confirm(`¿Eliminar "${title}"?\n\nSe excluirá de los cálculos y no volverá a aparecer en futuros scrapings.`)) return
    try {
      const res = await fetch('/api/listings/delete', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_id: sourceId }),
      })
      const data = await res.json()
      if (data.error) { alert(data.error); return }
      setListings(ls => ls.filter(l => l.source_id !== sourceId))
    } catch { alert('Error al eliminar') }
  }

  const isBlk = (l: Listing) => l.is_blocked || detectBlocked(`${l.title ?? ''} ${l.description ?? ''}`)
  const blocked = listings.filter(isBlk)
  const suspicious = listings.filter(l => !isBlk(l) && l.price_status === 'suspicious')
  const unknown = listings.filter(l => !isBlk(l) && l.price_status === 'unknown')

  function Section({ title, items, color }: { title: string; items: Listing[]; color: string }) {
    if (!items.length) return null
    return (
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className={`px-5 py-3 border-b border-slate-100 flex items-center gap-2`}>
          <span className={`w-2 h-2 rounded-full ${color}`} />
          <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
          <span className="text-xs text-slate-400">({items.length})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="text-left py-2.5 px-4 text-xs font-medium text-slate-500">Título</th>
                <th className="text-left py-2.5 px-4 text-xs font-medium text-slate-500">Modelo detectado</th>
                <th className="text-right py-2.5 px-4 text-xs font-medium text-slate-500">Precio original</th>
                <th className="py-2.5 px-4 text-xs font-medium text-slate-500">Descripción</th>
                <th className="py-2.5 px-4 text-xs font-medium text-slate-500">Corregir</th>
                <th className="py-2.5 px-4 text-xs font-medium text-slate-500">Acción</th>
              </tr>
            </thead>
            <tbody>
              {items.map(l => (
                <tr key={l.source_id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-2.5 px-4 max-w-[180px] truncate text-slate-700">{l.title}</td>
                  <td className="py-2.5 px-4 text-slate-500">{l.model ?? <span className="text-slate-300">No detectado</span>}</td>
                  <td className="py-2.5 px-4 text-right text-amber-600 font-medium">
                    {l.price_original != null
                      ? `Bs ${l.price_original.toLocaleString()}`
                      : l.price_status === 'unknown' ? 'Sin precio' : '—'
                    }
                  </td>
                  <td className="py-2.5 px-4 max-w-[240px] text-xs text-slate-400 truncate">
                    {l.description?.slice(0, 80) ?? '—'}
                  </td>
                  <td className="py-2.5 px-4">
                    <PriceCorrector sourceId={l.source_id} onSaved={load} />
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      {l.listing_url && (
                        <a href={l.listing_url} target="_blank" rel="noopener noreferrer"
                          className="bg-indigo-50 text-indigo-700 text-xs px-2.5 py-1.5 rounded-lg hover:bg-indigo-100 font-medium">
                          Ver en FB →
                        </a>
                      )}
                      <Link href={`/agregar?id=${encodeURIComponent(l.source_id)}`}
                        className="p-1.5 rounded-md text-slate-500 hover:bg-indigo-50 hover:text-indigo-600" title="Editar">
                        <Pencil className="w-3.5 h-3.5" />
                      </Link>
                      <button onClick={() => remove(l.source_id, l.title)}
                        className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600" title="Eliminar">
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
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Revisión de precios</h1>
        <p className="text-sm text-slate-500">
          {listings.length} anuncios requieren verificación manual
        </p>
      </div>

      {listings.length === 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <p className="text-slate-400">No hay anuncios que revisar. ¡Todo está limpio!</p>
        </div>
      )}

      <Section title="Bloqueados / Bypass" items={blocked} color="bg-slate-500" />
      <Section title="Precio sospechoso" items={suspicious} color="bg-red-400" />
      <Section title="Sin precio" items={unknown} color="bg-amber-400" />
    </div>
  )
}
