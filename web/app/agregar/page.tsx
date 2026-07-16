'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ALL_MODELS } from '@/lib/analytics'
import type { Listing } from '@/lib/types'

const STORAGE = [64, 128, 256, 512, 1024]
const CONDITIONS = [
  { v: 'new', l: 'Nuevo' },
  { v: 'like_new', l: 'Como nuevo' },
  { v: 'good', l: 'Bueno' },
  { v: 'fair', l: 'Con detalles' },
  { v: 'damaged', l: 'Dañado' },
]

const inputCls =
  'w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500'

const EMPTY = {
  model: '', price: '', currency: 'BOB', storage_gb: '', color: '',
  battery_health_pct: '', condition: '', title: '', description: '', listing_url: '', is_blocked: false,
}

function AddOrEditForm() {
  const router = useRouter()
  const params = useSearchParams()
  const editId = params.get('id')
  const isEdit = Boolean(editId)

  const [form, setForm] = useState({ ...EMPTY })
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(isEdit)
  const [msg, setMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    if (!editId) return
    fetch('/api/listings').then(r => r.json()).then(d => {
      const l: Listing | undefined = (d.listings ?? []).find((x: Listing) => x.source_id === editId)
      if (l) {
        setForm({
          model: l.model ?? '', price: l.price != null ? String(l.price) : '', currency: l.currency || 'BOB',
          storage_gb: l.storage_gb != null ? String(l.storage_gb) : '', color: l.color ?? '',
          battery_health_pct: l.battery_health_pct != null ? String(l.battery_health_pct) : '',
          condition: l.condition ?? '', title: l.title ?? '', description: l.description ?? '',
          listing_url: l.listing_url ?? '', is_blocked: Boolean(l.is_blocked),
        })
      }
      setLoading(false)
    })
  }, [editId])

  function set(k: string, v: string | boolean) {
    setForm(f => ({ ...f, [k]: v }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true); setMsg(null)
    try {
      const url = isEdit ? '/api/listings/edit' : '/api/listings/manual'
      const body = isEdit ? { ...form, source_id: editId } : form
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (data.error) { setMsg({ type: 'error', text: data.error }); setSaving(false); return }
      if (isEdit) {
        setMsg({ type: 'ok', text: 'Cambios guardados.' })
        router.refresh()
        setTimeout(() => router.push('/listings'), 800)
      } else {
        setMsg({ type: 'ok', text: `Anuncio agregado (${data.model ?? 'modelo no detectado'}).` })
        setForm({ ...EMPTY })
        router.refresh()
      }
    } catch {
      setMsg({ type: 'error', text: 'Error de conexión' })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="max-w-2xl mx-auto py-12 text-center text-slate-400">Cargando anuncio…</div>
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-800">{isEdit ? 'Editar anuncio' : 'Agregar anuncio'}</h1>
      </div>

      <form onSubmit={submit} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Modelo *</label>
            <select className={inputCls} value={form.model} onChange={e => set('model', e.target.value)}>
              <option value="">Elegí un modelo</option>
              {ALL_MODELS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Almacenamiento</label>
            <select className={inputCls} value={form.storage_gb} onChange={e => set('storage_gb', e.target.value)}>
              <option value="">—</option>
              {STORAGE.map(s => <option key={s} value={s}>{s >= 1024 ? '1 TB' : `${s} GB`}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Precio</label>
            <div className="flex gap-2">
              <input type="number" className={inputCls} placeholder="Ej: 2400" value={form.price} onChange={e => set('price', e.target.value)} />
              <select className="border border-slate-200 rounded-lg px-2 text-sm" value={form.currency} onChange={e => set('currency', e.target.value)}>
                <option value="BOB">Bs</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Batería %</label>
            <input type="number" min={0} max={100} className={inputCls} placeholder="Ej: 89" value={form.battery_health_pct} onChange={e => set('battery_health_pct', e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Color</label>
            <input type="text" className={inputCls} placeholder="Ej: Midnight" value={form.color} onChange={e => set('color', e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Condición</label>
            <select className={inputCls} value={form.condition} onChange={e => set('condition', e.target.value)}>
              <option value="">—</option>
              {CONDITIONS.map(c => <option key={c.v} value={c.v}>{c.l}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Título</label>
          <input type="text" className={inputCls} value={form.title} onChange={e => set('title', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Descripción</label>
          <textarea className={inputCls} rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Link del anuncio</label>
          <input type="url" className={inputCls} placeholder="https://facebook.com/marketplace/item/..." value={form.listing_url} onChange={e => set('listing_url', e.target.value)} />
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={form.is_blocked} onChange={e => set('is_blocked', e.target.checked)} />
          Equipo bloqueado / bypass
        </label>

        {msg && (
          <div className={`text-sm rounded-lg px-3 py-2 ${msg.type === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
            {msg.text}
          </div>
        )}

        <div className="flex gap-2">
          <button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium px-5 py-2 rounded-lg">
            {saving ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Agregar anuncio'}
          </button>
          {isEdit && (
            <button type="button" onClick={() => router.push('/listings')} className="text-slate-500 text-sm px-4 py-2 rounded-lg hover:bg-slate-100">
              Cancelar
            </button>
          )}
        </div>
      </form>
    </div>
  )
}

export default function AddListingPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-slate-400">Cargando…</div>}>
      <AddOrEditForm />
    </Suspense>
  )
}
