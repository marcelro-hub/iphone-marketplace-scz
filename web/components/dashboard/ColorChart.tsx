'use client'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts'
import { colorPopularity } from '@/lib/analytics'
import type { Listing } from '@/lib/types'

// Color aproximado para la barra según el nombre oficial.
const SWATCH: [RegExp, string][] = [
  [/desert/i, '#c2a878'], [/natural titanium/i, '#bfb9ad'], [/white tit|white|blanco|starlight|plata|silver/i, '#d9dadb'],
  [/black tit|space black|graphite|space gray|negro|midnight|black/i, '#3a3a3c'],
  [/blue tit|sierra|pacific|mist|deep blue|ultramarine|azul|blue/i, '#3b6fb6'],
  [/deep purple|purple|morado|lila/i, '#6b5b95'],
  [/alpine|midnight green|teal|sage|verde|green/i, '#3f7d5a'],
  [/red|rojo/i, '#c0392b'], [/pink|rosa/i, '#e6a6bd'], [/yellow|amarillo/i, '#e6c84f'],
  [/gold|dorado/i, '#d4b87a'], [/coral/i, '#ff7f6b'], [/orange|naranja/i, '#e08a3c'],
  [/lavender|lavanda/i, '#b9a7d6'],
]
const swatch = (c: string) => (SWATCH.find(([re]) => re.test(c)) ?? [, '#94a3b8'])[1] as string

export default function ColorChart({ listings }: { listings: Listing[] }) {
  const data = colorPopularity(listings).slice(0, 12)
  if (!data.length) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-center h-[260px]">
        <p className="text-slate-400 text-sm">Sin datos de color suficientes</p>
      </div>
    )
  }
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">Colores más publicados</h3>
      <ResponsiveContainer width="100%" height={Math.max(220, data.length * 24)}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 30, bottom: 0, left: 40 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
          <YAxis type="category" dataKey="color" tick={{ fontSize: 10 }} width={110} />
          <Tooltip formatter={v => [v, 'Anuncios']} />
          <Bar dataKey="count" radius={[0, 4, 4, 0]}>
            {data.map(d => <Cell key={d.color} fill={swatch(d.color)} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
