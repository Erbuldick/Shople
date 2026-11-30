import type { Marketplace } from '@/types'

const MARKETPLACE_DOMAINS: Record<Marketplace, string> = {
  wb: 'wildberries.ru',
  ozon: 'ozon.ru',
  yandex: 'market.yandex.ru',
  kaspi: 'kaspi.kz',
}

/** Ссылка на карточку товара по маркетплейсу и id — если автор не дал свою. */
function defaultProductUrl(marketplace: Marketplace, productId: string): string {
  switch (marketplace) {
    case 'wb':
      return `https://www.wildberries.ru/catalog/${productId}/detail.aspx`
    case 'ozon':
      return `https://www.ozon.ru/product/${productId}/`
    case 'yandex':
      return `https://market.yandex.ru/product--${productId}`
    case 'kaspi':
      return `https://kaspi.kz/shop/p/${productId}/`
    default:
      return '#'
  }
}

export interface ProductLinkInput {
  deeplink?: string | null
  /** Партнёрская короткая ссылка (Mobzio) — приоритетнее канонической. */
  affiliateUrl?: string | null
  marketplace?: Marketplace | null
  productId?: string | null
}

/**
 * Итоговая ссылка на товар:
 * 1) партнёрская короткая ссылка (если автор её задал),
 * 2) ссылка автора / канонический URL товара,
 * 3) иначе — построенная по маркетплейсу и id,
 * 4) иначе — '#'.
 */
export function buildProductUrl(product: ProductLinkInput): string {
  const affiliate = product.affiliateUrl?.trim()
  if (affiliate && affiliate !== '#' && affiliate.startsWith('https://')) {
    return affiliate
  }

  const own = product.deeplink?.trim()

  if (own && own !== '#' && own.startsWith('http')) {
    return own
  }

  if (product.marketplace && product.productId) {
    return defaultProductUrl(product.marketplace, product.productId)
  }

  return '#'
}

/**
 * Добавляет метки источника, если ссылка ведёт на домен маркетплейса
 * и в ней ещё нет utm_source. Партнёрские ссылки не трогаем.
 */
export function withAttribution(url: string, marketplace: Marketplace | null | undefined, videoId?: string): string {
  if (!url || url === '#' || !marketplace) return url

  const domain = MARKETPLACE_DOMAINS[marketplace]
  if (!domain || !url.includes(domain)) return url
  if (/[?&]utm_source=/.test(url)) return url

  const separator = url.includes('?') ? '&' : '?'
  const campaign = videoId ? `&utm_campaign=${encodeURIComponent(videoId)}` : ''
  return `${url}${separator}utm_source=shople&utm_medium=video${campaign}`
}

export function isMobileUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(navigator.userAgent)
}

/**
 * Открывает ссылку на товар.
 * Mobile → переход в текущем окне (universal link открывает приложение).
 * Desktop → новая вкладка.
 */
export function openProductUrl(url: string): void {
  if (!url || url === '#') return

  if (isMobileUserAgent()) {
    window.location.href = url
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

export { MARKETPLACE_DOMAINS }
