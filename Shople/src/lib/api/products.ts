import type { SupabaseClient } from '@supabase/supabase-js'
import { MARKETPLACE_LABELS, type Marketplace } from '@/lib/marketplace'
import { MAX_PRODUCTS_PER_MARKETPLACE } from '@/lib/constants'

/**
 * Работа с каталогом товаров, общая для загрузки и редактирования.
 *
 * Каталог `products` общий: одна запись на пару `(marketplace, product_id)`.
 * Связь с конкретным видео и презентационные поля живут в `video_products`,
 * поэтому здесь только «найди или создай запись каталога».
 */

export const PRODUCTS_TABLE = 'products'

/**
 * Находит товар по паре `(marketplace, product_id)` или создаёт его.
 * Параллельная загрузка может создать тот же товар — тогда читаем повторно.
 */
export async function ensureProduct(
  supabase: SupabaseClient,
  input: { marketplace: Marketplace; productId: string; deeplink: string }
): Promise<string | null> {
  const { marketplace, productId, deeplink } = input

  const findExisting = async (): Promise<string | null> => {
    const { data, error } = await supabase
      .from(PRODUCTS_TABLE)
      .select('id')
      .eq('marketplace', marketplace)
      .eq('product_id', productId)
      .limit(1)
      .maybeSingle()

    if (error) {
      console.error('Product lookup error:', error.message)
      return null
    }
    return data?.id ?? null
  }

  const existingId = await findExisting()
  if (existingId) return existingId

  const { data: created, error } = await supabase
    .from('products')
    .insert({
      marketplace,
      product_id: productId,
      // Название видео не подставляем: у товара своё имя, его задаёт автор
      title: `${MARKETPLACE_LABELS[marketplace]} · ${productId}`,
      deeplink,
    })
    .select('id')
    .single()

  if (error) {
    // Параллельный запрос успел создать тот же товар
    if (error.code === '23505') return findExisting()

    console.error('Product creation error:', error.message)
    return null
  }

  return created?.id ?? null
}

/** Сколько ещё товаров этого маркетплейса можно привязать к видео. */
export function remainingProductSlots(
  linkedInGroup: number,
  limit: number = MAX_PRODUCTS_PER_MARKETPLACE
): number {
  return Math.max(0, limit - linkedInGroup)
}

/** Следующая позиция в списке товаров видео (после самого большого `position`). */
export function nextProductPosition(links: Array<{ position?: number | null }>): number {
  const max = links.reduce((acc, link) => {
    const value = Number(link?.position ?? 0)
    return Number.isFinite(value) && value > acc ? value : acc
  }, -1)

  return max + 1
}

/**
 * Обрезает список товаров по лимиту на маркетплейс, сохраняя порядок.
 *
 * Лимит не на видео целиком, а на каждый маркетплейс: 5 товаров Ozon и
 * 5 товаров WB — это допустимо. Порядок входа сохраняется, «лишние» просто
 * отбрасываются (используется при загрузке, где ссылок может быть много).
 */
export function limitProductsPerMarketplace<T extends { marketplace: Marketplace }>(
  items: T[],
  limit: number = MAX_PRODUCTS_PER_MARKETPLACE
): T[] {
  const counters = new Map<Marketplace, number>()
  const result: T[] = []

  for (const item of items) {
    const used = counters.get(item.marketplace) ?? 0
    if (used >= limit) continue

    counters.set(item.marketplace, used + 1)
    result.push(item)
  }

  return result
}
