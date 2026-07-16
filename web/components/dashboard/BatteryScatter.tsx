'use client'
import { useState, useMemo } from 'react'
import { ScatterChart, Scatter, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, ReferenceLine } from 'recharts'
import { Listing } from '@/lib/types'
import { modelColor, modelRank } from '@/lib/analytics'

// Regresión lineal simple: devuelve pendiente, intercepto, r² y extremos.
function linregress(pts: { battery: number; price: number }[]) {
  const n = pts.length
  if (n < 3) return null
  const mx = pts.reduce((s, p) => s + p.battery, 0) / n
  const my = pts.reduce((s, p) => s + p.price, 0) / n
  let sxx = 0, sxy = 0, syy = 0
  for (const p of pts) {
    sxx += (p.battery - mx) ** 2
    sxy += (p.battery - mx) * (p.price - my)
    syy += (p.price - my) ** 2
  }
  if (sxx === 0 || syy === 0) return null
  const slope = sxy / sxx
  const intercept = my - slope * mx
  const r2 = (sxy * sxy) / (sxx * syy)
  const xs = pts.map(p => p.battery)
  const x1 = Math.min(...xs), x2 = Math.max(...xs)
  return { slope, intercept, r2, x1, y1: slope * x1 + intercept, x2, y2: slope * x2 + intercept }
}

export default function BatteryScatter({ listings }: { listings: Listing[] }) {
  const base = useMemo(
    () =>
      listings.filter(
        l => l.model && l.battery_health_pct !== null && l.price !== null && l.price_status === 'ok'
      ),
    [listings]
  )

  const models = useMemo(
    () => Array.from(new Set(base.map(l => l.model as string))).sort((a, b) => modelRank(a) - modelRank(b)),
    [base]
  )

  const [selected, setSelected] = useState<string>('')

  const filtered = selected ? base.filter(l => l.model === selected) : base

  // agrupar por modelo para colorear cada serie
  const series = useMemo(() => {
    const map = new Map<string, { battery: number; price: number; title: string }[]>()
    for (const l of filtered) {
      const m = l.model as string
      if (!map.has(m)) map.set(m, [])
      map.get(m)!.push({ battery: l.battery_health_pct as number, price: l.price as number, title: l.title })
    }
    return Array.from(map.entries()).sort((a, b) => modelRank(a[0]) - modelRank(b[0]))
  }, [filtered])

  // Tendencia lineal (solo tiene sentido al filtrar un modelo)
  const trend = useMemo(
    () => (selected ? linregress(filtered.map(l => ({ battery: l.battery_health_pct as number, price: l.price as number }))) : null),
    [selected, filtered]
  )

  if (base.length < 3) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-center h-[310px]">
        <p className="text-slate-400 text-sm">Pocos datos con batería y precio para mostrar</p>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">Batería vs Precio</h3>
          {trend && (
            <p className="text-xs text-slate-500 mt-0.5">
              Tendencia: {trend.slope >= 0 ? '+' : ''}Bs {Math.round(trend.slope)} por +1% batería ·{' '}
              <span className={trend.r2 >= 0.5 ? 'text-emerald-600' : 'text-slate-400'}>R² {trend.r2.toFixed(2)}</span>
              {trend.r2 >= 0.5 ? ' (relación lineal clara)' : ' (relación débil)'}
            </p>
          )}
        </div>
        <select
          value={selected}
          onChange={e => setSelected(e.target.value)}
          className="border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
        >
          <option value="">Todos los modelos</option>
          {models.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <ResponsiveContainer width="100%" height={selected ? 280 : 300}>
        <ScatterChart margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="battery" name="Batería" unit="%" type="number" domain={[50, 100]} tick={{ fontSize: 11 }} />
          <YAxis dataKey="price" name="Precio" tickFormatter={v => `${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
          <Tooltip
            formatter={(v, name) => {
              const n = name as string
              const val = Number(v)
              return n === 'Batería' ? [`${val}%`, 'Batería'] : [`Bs ${val.toLocaleString()}`, 'Precio']
            }}
          />
          {!selected && series.length > 1 && (
            <Legend wrapperStyle={{ fontSize: 10 }} formatter={v => (v as string).replace('iPhone ', '')} />
          )}
          {series.map(([model, pts]) => (
            <Scatter key={model} name={model} data={pts} fill={modelColor(model)} fillOpacity={0.75} />
          ))}
          {trend && (
            <ReferenceLine
              segment={[{ x: trend.x1, y: trend.y1 }, { x: trend.x2, y: trend.y2 }]}
              stroke="#4f46e5" strokeWidth={2} strokeDasharray="5 4" ifOverflow="extendDomain"
            />
          )}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  )
}
