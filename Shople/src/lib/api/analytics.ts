import { createClient } from '@/lib/supabase/server'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_PRODUCT_CLICKS } from '@/lib/demo/fixtures'
import { failLoading } from './errors'
import type { Marketplace } from '@/lib/marketplace'

/**
 * Переходы в магазины по товарам.
 *
 * `video_events` остаётся write-only: автору недоступен прямой SELECT, данные
 * отдаёт RPC `get_creator_product_clicks`, которая сама ограничивает выборку
 * его видео. Здесь только форма и устойчивый разбор ответа.
 */
export interface ProductClicks {
  productId: string
  title: string
  marketplace: Marketplace | null
  clicks: number
  lastClickedAt: string | null
}

export interface ProductClicksStats {
  /** Всего переходов за период. */
  total: number
  items: ProductClicks[]
  /** Период в днях: подпись в интерфейсе не должна расходиться с данными. */
  days: number
}

const MARKETPLACES: Marketplace[] = ['wb', 'ozon', 'yandex', 'kaspi']

function toMarketplace(value: string | null | undefined): Marketplace | null {
  return MARKETPLACES.includes(value as Marketplace) ? (value as Marketplace) : null
}

/** Строка RPC → доменная модель; битые значения не ломают список. */
export function mapProductClicks(rows: unknown): ProductClicks[] {
  if (!Array.isArray(rows)) return []

  return rows
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      const item = row as Record<string, unknown>
      const productId = typeof item.product_id === 'string' ? item.product_id : ''
      const title = typeof item.title === 'string' ? item.title.trim() : ''
      const clicks = Number(item.clicks ?? 0)

      if (!productId || !Number.isFinite(clicks) || clicks <= 0) return null

      return {
        productId,
        title: title || 'Товар',
        marketplace: toMarketplace(typeof item.marketplace === 'string' ? item.marketplace : null),
        clicks,
        lastClickedAt:
          typeof item.last_clicked_at === 'string' ? item.last_clicked_at : null,
      }
    })
    .filter((item): item is ProductClicks => item !== null)
}

/** Агрегат по товарам за период. Ошибку не глотаем — вызывающий решает. */
export async function fetchProductClicks(days = 30): Promise<ProductClicksStats> {
  if (isDemoMode()) return DEMO_PRODUCT_CLICKS

  const supabase = await createClient()
  if (!supabase) return { total: 0, items: [], days }

  const period = Number.isFinite(days) && days > 0 ? Math.floor(days) : 30
  const { data, error } = await supabase.rpc('get_creator_product_clicks', { p_days: period })

  if (error) {
    throw failLoading('product-clicks', error.message)
  }

  const items = mapProductClicks(data)

  return {
    total: items.reduce((sum, item) => sum + item.clicks, 0),
    items,
    days: period,
  }
}
