export interface Listing {
  source_id: string
  listing_url: string
  data_source: string
  title: string
  description: string | null
  price: number | null
  price_original: number | null
  price_status: 'ok' | 'unknown' | 'suspicious'
  currency: string
  location: string
  image_urls: string[]
  posted_at: string | null
  is_active: boolean
  is_sold: boolean
  scraped_at: string
  model: string | null
  storage_gb: number | null
  color: string | null
  battery_health_pct: number | null
  condition: 'new' | 'like_new' | 'good' | 'fair' | 'damaged' | null
  is_unlocked: boolean | null
  has_damage: boolean
  is_blocked: boolean
  parse_confidence: number
  needs_review: boolean
  sold_at: string | null
}

export interface ModelStat {
  model: string
  count: number
  avgPrice: number
  minPrice: number
  maxPrice: number
  avgBattery: number | null
}

export interface VariantStat {
  key: string
  model: string
  storage: number | null
  label: string       // ej: "iPhone 11 128GB"
  shortLabel: string  // ej: "11 · 128GB"
  count: number
  avgPrice: number
  minPrice: number
  maxPrice: number
  avgBattery: number | null
}

export interface DashboardStats {
  totalListings: number
  withPrice: number
  avgPrice: number
  minPrice: number
  maxPrice: number
  avgBattery: number | null
  modelsCount: number
  needsReview: number
  blockedCount: number
  defectCount: number
  byModel: ModelStat[]
  byVariant: VariantStat[]
  importedAt: string | null
}
