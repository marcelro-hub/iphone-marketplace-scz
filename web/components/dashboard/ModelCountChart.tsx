'use client'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts'
import { ModelStat } from '@/lib/types'

const COLORS = ['#6366f1','#8b5cf6','#a78bfa','#818cf8','#c4b5fd','#ddd6fe','#ede9fe',
  '#4f46e5','#7c3aed','#6d28d9','#5b21b6','#4c1d95','#2e1065','#1e1b4b']

export default function ModelCountChart({ data }: { data: ModelStat[] }) {
  const chartData = data.filter(d => d.model !== 'Sin modelo')

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">Anuncios por modelo</h3>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 30, bottom: 0, left: 60 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11 }} />
          <YAxis type="category" dataKey="model" tick={{ fontSize: 10 }} width={70}
            tickFormatter={v => v.replace('iPhone ', '')} />
          <Tooltip formatter={v => [Number(v), 'Anuncios']} />
          <Bar dataKey="count" radius={[0, 4, 4, 0]}>
            {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
