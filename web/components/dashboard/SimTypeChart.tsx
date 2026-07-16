import { simTypeImpact } from '@/lib/analytics'
import type { Listing } from '@/lib/types'

function Cell({ avg, n }: { avg: number; n: number }) {
  if (!n) return <span className="text-slate-300">—</span>
  return (
    <span>
      <span className="font-medium text-slate-700">Bs {avg.toLocaleString()}</span>
      <span className="text-slate-400 text-xs"> ({n})</span>
    </span>
  )
}

export default function SimTypeChart({ listings }: { listings: Listing[] }) {
  const { rows, overall } = simTypeImpact(listings)

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">Precio por tipo de SIM</h3>

      <div className="grid grid-cols-3 gap-3 mb-4">
        {([['eSIM', overall.esim], ['Chip físico', overall.physical], ['Híbrido', overall.dual]] as const).map(([label, c]) => (
          <div key={label} className="bg-slate-50 rounded-lg p-3 text-center">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-lg font-bold text-indigo-600">{c.n ? `Bs ${c.avg.toLocaleString()}` : '—'}</p>
            <p className="text-xs text-slate-400">{c.n} anuncios</p>
          </div>
        ))}
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left py-2 px-3 text-xs font-medium text-slate-500">Modelo</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">eSIM</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Chip físico</th>
                <th className="text-right py-2 px-3 text-xs font-medium text-slate-500">Híbrido</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.model} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="py-2 px-3 text-slate-700">{r.model}</td>
                  <td className="py-2 px-3 text-right"><Cell {...r.esim} /></td>
                  <td className="py-2 px-3 text-right"><Cell {...r.physical} /></td>
                  <td className="py-2 px-3 text-right"><Cell {...r.dual} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
