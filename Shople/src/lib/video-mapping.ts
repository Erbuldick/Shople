import type { Marketplace } from '@/types'

/**
 * Преобразование связей `video_products` → товары для UI.
 *
 * Одна и та же логика (сортировка по position, отбрасывание битых связей,
 * форматирование цены) была скопирована в основной ленте, ленте подписок
 * и на публичной странице видео. Здесь она одна, чтобы форматы не разъезжались.
 */

export interface RawProductRow {
  id: string
  title: string
  price: number | string | null
  image_url: string | null
  deeplink: string | null
  marketplace: string | null
  product_id: string | null
}

export interface RawVideoProductLink {
  position?: number | null
  products?: RawProductRow | RawProductRow[] | null
}

export interface NormalizedProduct {
  id: string
  title: string
  /** Готовая подпись цены: «2 990 ₽» или пустая строка. */
  priceLabel: string
  imageUrl: string | null
  deeplink: string | null
  marketplace: Marketplace | null
  productId: string | null
}

const MARKETPLACES: readonly string[] = ['wb', 'ozon', 'yandex', 'kaspi']

/** `null`/`undefined` → пустая строка; иначе «<цена> ₽». */
export function formatProductPrice(price: number | string | null | undefined): string {
  if (price === null || price === undefined) return ''
  const text = String(price).trim()
  if (!text) return ''
  return text.includes('₽') ? text : `${text} ₽`
}

function normalize(row: RawProductRow | null | undefined): NormalizedProduct | null {
  if (!row?.id) return null

  return {
    id: row.id,
    title: row.title ?? '',
    priceLabel: formatProductPrice(row.price),
    imageUrl: row.image_url ?? null,
    deeplink: row.deeplink ?? null,
    marketplace:
      row.marketplace && MARKETPLACES.includes(row.marketplace)
        ? (row.marketplace as Marketplace)
        : null,
    productId: row.product_id ?? null,
  }
}

/** Связи видео ↔ товары в порядке `position`, только с существующим товаром. */
export function mapVideoProducts(links: RawVideoProductLink[] | null | undefined): NormalizedProduct[] {
  if (!links?.length) return []

  return links
    .slice()
    .sort((a, b) => (a?.position ?? 0) - (b?.position ?? 0))
    .map((link) => {
      const product = link?.products
      return Array.isArray(product) ? product[0] : product
    })
    .map(normalize)
    .filter((product): product is NormalizedProduct => product !== null)
}

/** Формат, который ждёт лента (`FeedProduct`): пустые строки вместо null. */
export function toFeedProducts(
  links: RawVideoProductLink[] | null | undefined
): Array<{
  id: string
  title: string
  price: string
  imageUrl: string
  deeplink: string
  marketplace?: Marketplace
  productId?: string
}> {
  return mapVideoProducts(links).map((product) => ({
    id: product.id,
    title: product.title,
    price: product.priceLabel,
    imageUrl: product.imageUrl ?? '',
    deeplink: product.deeplink ?? '#',
    marketplace: product.marketplace ?? undefined,
    productId: product.productId ?? undefined,
  }))
}
