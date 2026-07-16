'use client'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts'
import { VariantStat } from '@/lib/types'
import { modelColor } from '@/lib/analytics'

export default function PriceByModelChart({ data }: { data: VariantStat[] }) {
  const chartData = data.filter(d => d.avgPrice > 0 && d.model !== 'Sin modelo')
  const height = Math.max(260, chartData.length * 26)

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">Precio promedio por modelo y capacidad</h3>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 50, bottom: 0, left: 75 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
          <YAxis type="category" dataKey="shortLabel" tick={{ fontSize: 10 }} width={85} />
          <Tooltip
            formatter={v => [`Bs ${Number(v).toLocaleString()}`, 'Promedio']}
            labelFormatter={(_, payload) =>
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (payload as any)?.[0]?.payload?.label ?? ''
            }
          />
          <Bar dataKey="avgPrice" radius={[0, 4, 4, 0]}>
            {chartData.map(d => <Cell key={d.key} fill={modelColor(d.model)} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
