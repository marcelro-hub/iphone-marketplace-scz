import { defectImpact } from '@/lib/analytics'
import type { Listing } from '@/lib/types'

export default function DefectImpact({ listings }: { listings: Listing[] }) {
  const { rows, overallPct } = defectImpact(listings)

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700">Impacto de un defecto en el precio</h3>

      {overallPct !== null && (
        <p className="text-sm text-slate-600 mt-2 mb-4">
          En promedio, un equipo <strong>defectuoso</strong> se vende{' '}
          <strong className="text-red-600">{overallPct}% más barato</strong> que uno limpio del mismo modelo.
        </p>
      )}

      {rows.length === 0 ? (
        <p className="text-slate-400 text-sm py-6 text-center">
          Aún no hay suficientes datos. Se necesitan equipos limpios Y defectuosos del mismo modelo para comparar.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left py-2 px-3 text-xs font-medium text-slate-500">Modelo</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Limpios</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Defectuosos</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Precio limpio</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Precio defecto</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Descuento</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.model} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="py-2 px-3 text-slate-700">{r.model}</td>
                  <td className="py-2 px-3 text-right text-slate-500">{r.cleanCount}</td>
                  <td className="py-2 px-3 text-right text-slate-500">{r.defectCount}</td>
                  <td className="py-2 px-3 text-right text-emerald-600">Bs {r.cleanAvg.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right text-amber-600">Bs {r.defectAvg.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right font-semibold">
                    <span className={r.discountPct > 0 ? 'text-red-600' : 'text-slate-400'}>
                      {r.discountPct > 0 ? `-${r.discountPct}%` : `${r.discountPct}%`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
