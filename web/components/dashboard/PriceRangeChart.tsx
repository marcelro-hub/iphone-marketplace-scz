'use client'
import { modelColor } from '@/lib/analytics'
import type { VariantStat } from '@/lib/types'

/**
 * "Box plot" simplificado: barra horizontal de min→max por variante
 * (modelo + capacidad), con un marcador en el promedio.
 */
export default function PriceRangeChart({ data }: { data: VariantStat[] }) {
  const rows = data.filter(v => v.maxPrice > 0 && v.minPrice !== v.maxPrice && v.model !== 'Sin modelo')
  if (!rows.length) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-center h-[200px]">
        <p className="text-slate-400 text-sm">Sin suficiente dispersión de precios para mostrar rangos</p>
      </div>
    )
  }

  const globalMax = Math.max(...rows.map(r => r.maxPrice))

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">Rango de precios por modelo y capacidad</h3>
      <div className="space-y-2.5">
        {rows.map(r => {
          const left = (r.minPrice / globalMax) * 100
          const width = ((r.maxPrice - r.minPrice) / globalMax) * 100
          const avgPos = (r.avgPrice / globalMax) * 100
          return (
            <div key={r.key} className="flex items-center gap-3 text-xs">
              <div className="w-28 shrink-0 text-slate-600 text-right">{r.shortLabel}</div>
              <div className="flex-1 relative h-6 bg-slate-50 rounded">
                <div
                  className="absolute h-6 rounded opacity-80"
                  style={{ left: `${left}%`, width: `${Math.max(width, 1.5)}%`, backgroundColor: modelColor(r.model) }}
                />
                <div className="absolute h-6 w-0.5 bg-white" style={{ left: `${avgPos}%` }} title={`Promedio: Bs ${r.avgPrice}`} />
              </div>
              <div className="w-28 shrink-0 text-slate-500 tabular-nums">
                {(r.minPrice / 1000).toFixed(1)}k–{(r.maxPrice / 1000).toFixed(1)}k
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
