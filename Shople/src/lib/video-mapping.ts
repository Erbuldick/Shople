import type { Marketplace } from '@/types'
import { isKnownMarketplace, marketplaceLabel } from './marketplace'

/**
 * Преобразование связей `video_products` → товары для UI.
 *
 * Одна и та же логика (сортировка по position, отбрасывание битых связей,
 * форматирование цены) была скопирована в основной ленте, ленте подписок,
 * на публичной странице видео и в поиске. Здесь она одна, чтобы форматы
 * не разъезжались.
 *
 * Данные берутся по приоритету:
 *   `display_*` связи  →  поля каталога `products`  →  аккуратный фолбэк.
 * Поля каталога не меняем из пользовательских запросов: запись общая
 * для всех видео, а презентация — своя у каждой связки.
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
  display_title?: string | null
  display_price?: number | string | null
  display_image_url?: string | null
  /** Партнёрская короткая ссылка (Mobzio) */
  display_deeplink?: string | null
  products?: RawProductRow | RawProductRow[] | null
}

export interface NormalizedProduct {
  id: string
  /** Готовое название для витрины: оверрайд → каталог → «Товар <маркетплейс>». */
  title: string
  /** Название, которое можно показать в редакторе (без заглушки). */
  titleForEditor: string
  /** В каталоге и в связи названия нет — витрина показывает фолбэк. */
  isTitleFallback: boolean
  /** Готовая подпись цены: «2 990 ₽» или пустая строка. */
  priceLabel: string
  /** Числовое значение цены — для полей редактирования. */
  priceValue: number | null
  imageUrl: string | null
  deeplink: string | null
  /**
   * Партнёрская короткая ссылка (Mobzio). Если задана — «Купить» ведёт по ней,
   * а `deeplink` остаётся каноническим URL товара для аналитики и allowlist.
   */
  affiliateUrl: string | null
  marketplace: Marketplace | null
  marketplaceLabel: string
  productId: string | null
}

/** Заглушка, которую писал `ensureProduct`: «Ozon · 3555659673». */
const PLACEHOLDER_TITLE = /^(Wildberries|Ozon|Яндекс Маркет|Kaspi)\s*·\s*\d+$/

/** Название-заглушка (маркетплейс и id вместо имени товара). */
export function isPlaceholderProductTitle(title: string | null | undefined): boolean {
  const text = (title ?? '').trim()
  return text === '' || PLACEHOLDER_TITLE.test(text)
}

/** `null`/`''` → null; иначе число ≥ 0. Строки с валютой не парсим. */
function toPriceNumber(price: number | string | null | undefined): number | null {
  if (price === null || price === undefined) return null
  if (typeof price === 'string' && (!price.trim() || price.includes('₽'))) return null

  const raw = typeof price === 'number' ? price : Number(String(price).trim().replace(',', '.'))
  if (!Number.isFinite(raw) || raw < 0) return null

  return Math.round(raw * 100) / 100
}

/**
 * «2990» → «2 990 ₽». Копейки показываем только когда они есть.
 * Неразрывный пробел Intl заменяем обычным: строка уходит в `title`,
 * копирование и тесты не должны зависеть от типа пробела.
 */
export function formatProductPrice(price: number | string | null | undefined): string {
  const value = toPriceNumber(price)
  if (value === null) {
    // Уже готовая подпись с валютой («от 990 ₽») — оставляем как есть
    const text = String(price ?? '').trim()
    return text.includes('₽') ? text : ''
  }

  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace(/\u00A0/g, ' ')

  return `${formatted} ₽`
}

function firstProduct(
  link: RawVideoProductLink | null | undefined
): RawProductRow | null {
  const product = link?.products
  if (!product) return null
  const row = Array.isArray(product) ? product[0] : product
  return row?.id ? row : null
}

function normalize(link: RawVideoProductLink | null | undefined): NormalizedProduct | null {
  const row = firstProduct(link)
  if (!row) return null

  const marketplace = isKnownMarketplace(row.marketplace ?? null)
    ? (row.marketplace as Marketplace)
    : null
  const label = marketplace ? marketplaceLabel(marketplace) : ''

  const overrideTitle = (link?.display_title ?? '').trim()
  const catalogTitle = (row.title ?? '').trim()
  const catalogTitleUsable = !isPlaceholderProductTitle(catalogTitle)

  const authorTitle = overrideTitle || (catalogTitleUsable ? catalogTitle : '')
  const title = authorTitle || (label ? `Товар ${label}` : 'Товар')
  const productId = row.product_id ?? null

  const overridePrice = toPriceNumber(link?.display_price)
  const catalogPrice = toPriceNumber(row.price)
  const priceValue = overridePrice ?? catalogPrice

  const overrideImage = (link?.display_image_url ?? '').trim()
  const imageUrl = overrideImage || row.image_url || null

  const affiliateUrl = (link?.display_deeplink ?? '').trim() || null

  return {
    id: row.id,
    title,
    titleForEditor: authorTitle,
    isTitleFallback: !authorTitle,
    priceLabel: formatProductPrice(priceValue),
    priceValue,
    imageUrl,
    deeplink: row.deeplink ?? null,
    affiliateUrl,
    marketplace,
    marketplaceLabel: label,
    productId,
  }
}

/** Связи видео ↔ товары в порядке `position`, только с существующим товаром. */
export function mapVideoProducts(
  links: RawVideoProductLink[] | null | undefined
): NormalizedProduct[] {
  if (!links?.length) return []

  return links
    .slice()
    .sort((a, b) => (a?.position ?? 0) - (b?.position ?? 0))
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
  affiliateUrl?: string
  marketplace?: Marketplace
  productId?: string
}> {
  return mapVideoProducts(links).map((product) => ({
    id: product.id,
    title: product.title,
    price: product.priceLabel,
    imageUrl: product.imageUrl ?? '',
    deeplink: product.deeplink ?? '#',
    affiliateUrl: product.affiliateUrl ?? undefined,
    marketplace: product.marketplace ?? undefined,
    productId: product.productId ?? undefined,
  }))
}
