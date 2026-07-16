import KPICards from '@/components/dashboard/KPICards'
import PriceByModelChart from '@/components/dashboard/PriceByModelChart'
import ModelCountChart from '@/components/dashboard/ModelCountChart'
import BatteryScatter from '@/components/dashboard/BatteryScatter'
import BatteryDepreciation from '@/components/dashboard/BatteryDepreciation'
import ConditionChart from '@/components/dashboard/ConditionChart'
import PriceRangeChart from '@/components/dashboard/PriceRangeChart'
import DefectImpact from '@/components/dashboard/DefectImpact'
import SimTypeChart from '@/components/dashboard/SimTypeChart'
import ColorChart from '@/components/dashboard/ColorChart'
import Link from 'next/link'
import { computeStats } from '@/lib/stats'
import { loadListings } from '@/lib/data'
import { isBlockedListing, isDefectListing, cityOf } from '@/lib/analytics'
import { getUsdRate } from '@/lib/supabase-server'

const CITY_TABS = [
  { key: '', label: 'Todas' },
  { key: 'Santa Cruz', label: 'Santa Cruz' },
  { key: 'Cochabamba', label: 'Cochabamba' },
]

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ city?: string }> }) {
  const { city = '' } = await searchParams
  const data = await loadListings()
  const usdRate = await getUsdRate()
  const listings = city ? data.listings.filter(l => cityOf(l) === city) : data.listings
  const stats = computeStats(listings, data.imported_at ?? null, usdRate)
  // Lista "limpia" para los gráficos principales (sin bloqueados ni defectuosos)
  const clean = listings.filter(l => !isBlockedListing(l) && !isDefectListing(l))

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Dashboard</h1>
          <p className="text-sm text-slate-500">
            iPhones en Facebook Marketplace{city ? ` · ${city}` : ' · Bolivia'}
            {stats.importedAt && (
              <> · Actualizado: {new Date(stats.importedAt).toLocaleDateString('es-BO')}</>
            )}
          </p>
        </div>
        <div className="flex gap-1 bg-white border border-slate-200 rounded-lg p-1">
          {CITY_TABS.map(t => (
            <Link key={t.key} href={t.key ? `/?city=${encodeURIComponent(t.key)}` : '/'}
              className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                city === t.key ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}>
              {t.label}
            </Link>
          ))}
        </div>
      </div>

      <KPICards stats={stats} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <PriceByModelChart data={stats.byVariant} />
        <ModelCountChart data={stats.byModel} />
      </div>

      <PriceRangeChart data={stats.byVariant} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BatteryScatter listings={clean} />
        <ConditionChart listings={clean} />
      </div>

      <BatteryDepreciation listings={clean} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SimTypeChart listings={listings} />
        <ColorChart listings={clean} />
      </div>

      <DefectImpact listings={listings} />

      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-700 mb-4">Mejores precios activos</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left py-2 px-3 text-xs font-medium text-slate-500">Título</th>
                <th className="text-left py-2 px-3 text-xs font-medium text-slate-500">Modelo</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Precio</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Batería</th>
                <th className="py-2 px-3"></th>
              </tr>
            </thead>
            <tbody>
              {clean
                .filter(l => l.price !== null && l.price_status === 'ok' && l.is_active)
                .sort((a, b) => (a.price ?? 0) - (b.price ?? 0))
                .slice(0, 8)
                .map(l => (
                  <tr key={l.source_id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="py-2 px-3 text-slate-700 max-w-[220px] truncate">{l.title}</td>
                    <td className="py-2 px-3 text-slate-500 text-xs">{l.model ?? '—'}</td>
                    <td className="py-2 px-3 text-right font-semibold text-indigo-600">
                      Bs {(l.price ?? 0).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-500">
                      {l.battery_health_pct ? `${l.battery_health_pct}%` : '—'}
                    </td>
                    <td className="py-2 px-3">
                      <a href={l.listing_url} target="_blank" rel="noopener noreferrer"
                        className="text-indigo-600 hover:underline text-xs">Ver →</a>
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
