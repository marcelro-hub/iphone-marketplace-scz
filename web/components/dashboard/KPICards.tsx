import { DashboardStats } from '@/lib/types'

function Card({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${color}`}>{value}</p>
      {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
    </div>
  )
}

export default function KPICards({ stats }: { stats: DashboardStats }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <Card
        label="Total anuncios"
        value={stats.totalListings.toString()}
        sub={`${stats.withPrice} con precio válido`}
        color="text-slate-800"
      />
      <Card
        label="Precio promedio"
        value={stats.avgPrice ? `Bs ${stats.avgPrice.toLocaleString()}` : '—'}
        sub={`Mín: Bs ${stats.minPrice.toLocaleString()} · Máx: Bs ${stats.maxPrice.toLocaleString()}`}
        color="text-indigo-600"
      />
      <Card
        label="Batería promedio"
        value={stats.avgBattery ? `${stats.avgBattery}%` : '—'}
        sub="De anuncios que mencionan batería"
        color="text-emerald-600"
      />
      <Card
        label="A revisar"
        value={stats.needsReview.toString()}
        sub="Sin precio o precio sospechoso"
        color="text-amber-600"
      />
    </div>
  )
}
