import type { Listing, DashboardStats, ModelStat, VariantStat } from './types'
import { modelRank, variantKey, variantLabel, variantShortLabel, variantRank, isBlockedListing, isDefectListing } from './analytics'

export const DEFAULT_USD_RATE = 6.96

export function computeStats(allListings: Listing[], importedAt: string | null, usdRate = DEFAULT_USD_RATE): DashboardStats {
  // Precio convertido a BOB (un anuncio en USD se convierte con el tipo de cambio).
  const bob = (l: Listing): number => {
    const p = l.price as number
    return l.currency === 'USD' ? Math.round(p * usdRate) : p
  }
  const okPrices = (items: Listing[]) =>
    items.filter(i => i.price !== null && i.price_status === 'ok').map(bob)

  const blockedCount = allListings.filter(isBlockedListing).length
  const defectCount = allListings.filter(l => !isBlockedListing(l) && isDefectListing(l)).length
  // Bloqueados/bypass y defectuosos NO entran en los cálculos principales.
  const listings = allListings.filter(l => !isBlockedListing(l) && !isDefectListing(l))

  const valid = listings.filter(l => l.price !== null && l.price_status === 'ok')
  const prices = valid.map(bob)
  const batteries = listings.filter(l => l.battery_health_pct !== null).map(l => l.battery_health_pct as number)

  // ── Por modelo (para popularidad / cantidad) ──
  const modelMap = new Map<string, Listing[]>()
  for (const l of listings) {
    const key = l.model ?? 'Sin modelo'
    if (!modelMap.has(key)) modelMap.set(key, [])
    modelMap.get(key)!.push(l)
  }
  const byModel: ModelStat[] = Array.from(modelMap.entries())
    .map(([model, items]) => {
      const p = okPrices(items)
      const b = items.filter(i => i.battery_health_pct !== null).map(i => i.battery_health_pct as number)
      return {
        model,
        count: items.length,
        avgPrice: p.length ? Math.round(p.reduce((a, b) => a + b, 0) / p.length) : 0,
        minPrice: p.length ? Math.min(...p) : 0,
        maxPrice: p.length ? Math.max(...p) : 0,
        avgBattery: b.length ? Math.round(b.reduce((a, b) => a + b, 0) / b.length) : null,
      }
    })
    .sort((a, b) => modelRank(a.model) - modelRank(b.model))

  // ── Por variante = modelo + capacidad (para comparar precios correctamente) ──
  const variantMap = new Map<string, Listing[]>()
  for (const l of listings) {
    const key = variantKey(l.model, l.storage_gb)
    if (!variantMap.has(key)) variantMap.set(key, [])
    variantMap.get(key)!.push(l)
  }
  const byVariant: VariantStat[] = Array.from(variantMap.values())
    .map(items => {
      const first = items[0]
      const p = okPrices(items)
      const b = items.filter(i => i.battery_health_pct !== null).map(i => i.battery_health_pct as number)
      return {
        key: variantKey(first.model, first.storage_gb),
        model: first.model ?? 'Sin modelo',
        storage: first.storage_gb,
        label: variantLabel(first.model, first.storage_gb),
        shortLabel: variantShortLabel(first.model, first.storage_gb),
        count: items.length,
        avgPrice: p.length ? Math.round(p.reduce((a, b) => a + b, 0) / p.length) : 0,
        minPrice: p.length ? Math.min(...p) : 0,
        maxPrice: p.length ? Math.max(...p) : 0,
        avgBattery: b.length ? Math.round(b.reduce((a, b) => a + b, 0) / b.length) : null,
      }
    })
    .sort((a, b) => variantRank(a.model, a.storage) - variantRank(b.model, b.storage))

  return {
    totalListings: listings.length,
    withPrice: valid.length,
    avgPrice: prices.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0,
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
    avgBattery: batteries.length ? Math.round(batteries.reduce((a, b) => a + b, 0) / batteries.length) : null,
    modelsCount: modelMap.size,
    needsReview: allListings.filter(l => l.needs_review).length,
    blockedCount,
    defectCount,
    byModel,
    byVariant,
    importedAt,
  }
}
