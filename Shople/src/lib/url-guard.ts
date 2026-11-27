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

/** Хост или поддомен разрешённого маркетплейса. */
export function isAllowedProductHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  return ALLOWED_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  )
}

/**
 * Разрешена ли ссылка на товар:
 * - только http/https;
 * - только домены маркетплейсов (включая поддомены);
 * - защита от `ozon.ru.evil.com` и `javascript:`.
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

export { ALLOWED_HOSTS }
