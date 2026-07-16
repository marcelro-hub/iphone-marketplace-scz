import { batteryDepreciationByModel } from '@/lib/analytics'
import type { Listing } from '@/lib/types'

export default function BatteryDepreciation({ listings }: { listings: Listing[] }) {
  const rows = batteryDepreciationByModel(listings)

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">Impacto de la batería en el precio</h3>

      {rows.length === 0 ? (
        <p className="text-slate-400 text-sm py-6 text-center">
          Aún no hay suficientes datos por modelo para estimar el impacto. Se necesitan varios anuncios del mismo
          modelo con distintos % de batería.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left py-2 px-3 text-xs font-medium text-slate-500">Modelo</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Anuncios</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Bs por +10% batería</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Confianza</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Precio prom.</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.model} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="py-2 px-3 text-slate-700">{r.model}</td>
                  <td className="py-2 px-3 text-right text-slate-500">{r.n}</td>
                  <td className="py-2 px-3 text-right font-semibold">
                    <span className={r.slopePer10 > 0 ? 'text-emerald-600' : r.slopePer10 < 0 ? 'text-red-500' : 'text-slate-400'}>
                      {r.slopePer10 > 0 ? '+' : ''}Bs {r.slopePer10.toLocaleString()}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right">
                    <span className={r.r2 >= 0.5 ? 'text-slate-700' : 'text-slate-300'}>
                      {r.r2.toFixed(2)}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right text-slate-500">Bs {r.avgPrice.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
