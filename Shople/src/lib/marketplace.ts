export type Marketplace = 'wb' | 'ozon' | 'yandex' | 'kaspi'

/** Человеческие названия маркетплейсов. Один словарь на весь проект. */
export const MARKETPLACE_LABELS: Record<Marketplace, string> = {
  wb: 'Wildberries',
  ozon: 'Ozon',
  yandex: 'Яндекс Маркет',
  kaspi: 'Kaspi',
}

/** Подпись для UI: известный маркетплейс → название, иначе пустая строка. */
export function marketplaceLabel(marketplace: string | null | undefined): string {
  return isKnownMarketplace(marketplace ?? null) ? MARKETPLACE_LABELS[marketplace as Marketplace] : ''
}

/**
 * Определяет маркетплейс по ссылке на товар.
 * Возвращает только значения из enum БД (`marketplace`).
 * Неизвестный домен → 'wb' (fallback, как было в проде).
 */
export function detectMarketplace(url: string): Marketplace {
  const u = url.toLowerCase()
  if (u.includes('wildberries') || u.includes('wb.ru')) return 'wb'
  if (u.includes('ozon')) return 'ozon'
  if (u.includes('market.yandex') || u.includes('market.ru')) return 'yandex'
  if (u.includes('kaspi')) return 'kaspi'
  return 'wb'
}

/**
 * Достаёт product_id из ссылки маркетплейса.
 * Форматы ссылок различаются; при неудаче берём последний сегмент пути.
 */
export function extractProductId(url: string, marketplace: Marketplace): string {
  const parts = url.split(/[?#]/)[0].split('/').filter(Boolean)

  if (marketplace === 'wb') {
    // /catalog/12345678/detail.aspx
    const i = parts.indexOf('catalog')
    if (i !== -1 && parts[i + 1]) return parts[i + 1]
  }

  if (marketplace === 'ozon') {
    // /product/название-12345678/
    const i = parts.indexOf('product')
    if (i !== -1 && parts[i + 1]) {
      const m = parts[i + 1].match(/(\d{5,})/)
      if (m) return m[1]
      return parts[i + 1]
    }
  }

  if (marketplace === 'yandex') {
    // /product--12345678 или /product/12345678
    const m = url.match(/(\d{5,})/)
    if (m) return m[1]
  }

  if (marketplace === 'kaspi') {
    // /p/12345678/
    const i = parts.indexOf('p')
    if (i !== -1 && parts[i + 1]) return parts[i + 1]
  }

  return parts[parts.length - 1] || String(Date.now())
}

export function isKnownMarketplace(value: string | null): value is Marketplace {
  return value === 'wb' || value === 'ozon' || value === 'yandex' || value === 'kaspi'
}

/**
 * Похоже ли значение на id товара, а не на хвост ссылки.
 *
 * `https://ozon.ru` — домен разрешён, но id товара в нём нет: последним
 * сегментом оказывается «ozon.ru», и без этой проверки в `products`
 * появлялся мусор, а кнопка «Купить» вела на несуществующий товар.
 */
export function isPlausibleProductId(value: string | null | undefined): boolean {
  if (!value) return false

  const id = value.trim()
  if (!id || id.length > 64) return false
  // Точка — признак хоста или имени файла, а не идентификатора
  if (id.includes('.')) return false
  if (/\s/.test(id)) return false

  return /[0-9A-Za-z_-]/.test(id)
}
