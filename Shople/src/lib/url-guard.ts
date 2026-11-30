/**
 * Белый список доменов маркетплейсов.
 * Нужен, чтобы в карточке «Купить» нельзя было указать фишинговую ссылку.
 */

const ALLOWED_HOSTS = [
  'wildberries.ru',
  'ozon.ru',
  'market.yandex.ru',
  'kaspi.kz',
] as const

/**
 * Домены партнёрских коротких ссылок (Mobzio).
 *
 * Провайдер отдаёт ссылки вида `brand.mobz.site/abc` и
 * `myshop.mobz.market/abc`, поэтому проверяем по суффиксу — как у маркетплейсов.
 * Продавец приносит готовую ссылку из кабинета Mobzio: публичного API у
 * провайдера нет (ответ от 30.11.2026).
 */
const AFFILIATE_HOSTS = ['mobz.site', 'mobz.market'] as const

/** Хост или поддомен разрешённого маркетплейса. */
export function isAllowedProductHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  return ALLOWED_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  )
}

/** Хост или поддомен партнёрских коротких ссылок. */
export function isAllowedAffiliateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  return AFFILIATE_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  )
}

/** Общая проверка «https, без учётных данных, домен из списка». */
function isHttpsOnAllowedHost(value: string | null | undefined, isHostAllowed: (host: string) => boolean): boolean {
  if (!value) return false

  const raw = value.trim()
  if (!raw) return false

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }

  // Партнёрские ссылки шлют в приложение маркетплейса — по http нельзя
  if (url.protocol !== 'https:') return false
  if (url.username || url.password) return false

  return isHostAllowed(url.hostname)
}

/**
 * Разрешена ли ссылка на товар:
 * - только http/https;
 * - только домены маркетплейсов (включая поддомены);
 * - защита от `ozon.ru.evil.com` и `javascript:`.
 *
 * Партнёрские короткие ссылки сюда не входят: у них отдельное поле и
 * отдельная проверка (`isAllowedAffiliateUrl`).
 */
export function isAllowedProductUrl(value: string | null | undefined): boolean {
  if (!value) return false

  const raw = value.trim()
  if (!raw) return false

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username || url.password) return false

  return isAllowedProductHost(url.hostname)
}

/**
 * Разрешена ли партнёрская короткая ссылка: только https и только домены
 * провайдера. `http` отклоняем — ссылку открывают в приложении маркетплейса.
 */
export function isAllowedAffiliateUrl(value: string | null | undefined): boolean {
  return isHttpsOnAllowedHost(value, isAllowedAffiliateHost)
}

export { ALLOWED_HOSTS, AFFILIATE_HOSTS }
