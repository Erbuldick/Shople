export type Marketplace = 'wb' | 'ozon' | 'yandex' | 'kaspi'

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
