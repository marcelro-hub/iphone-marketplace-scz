'use client'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { conditionDistribution } from '@/lib/analytics'
import type { Listing } from '@/lib/types'

const COLORS: Record<string, string> = {
  new: '#10b981', like_new: '#6366f1', good: '#f59e0b', fair: '#f97316', damaged: '#ef4444',
}

export default function ConditionChart({ listings }: { listings: Listing[] }) {
  const data = conditionDistribution(listings)

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">Estado de los equipos</h3>
      <ResponsiveContainer width="100%" height={260}>
        <PieChart>
          <Pie data={data} dataKey="count" nameKey="label" cx="50%" cy="50%" outerRadius={90} label={(p: { name?: string; value?: number }) => `${p.name}: ${p.value}`} labelLine={false} fontSize={11}>
            {data.map(d => <Cell key={d.condition} fill={COLORS[d.condition] ?? '#94a3b8'} />)}
          </Pie>
          <Tooltip formatter={v => [Number(v), 'Anuncios']} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}
