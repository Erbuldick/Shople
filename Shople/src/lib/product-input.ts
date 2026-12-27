/**
 * Ввод данных товара от автора: название, цена, ссылка на фото.
 *
 * Один модуль на клиент и сервер: форма проверяет до отправки, маршрут —
 * после. Раньше такие проверки дублировались и расходились (интерфейс
 * обещал одно, сервер резал другое).
 */

export const MAX_PRODUCT_TITLE_LENGTH = 200
export const MAX_PRODUCT_PRICE = 999_999_999
export const MAX_PRODUCT_IMAGE_URL_LENGTH = 2048

/** Проверяемое значение: `string | null` — допустимый «сброс» оверрайда. */
export interface ProductOverrideInput {
  title: string | null
  price: number | null
  imageUrl: string | null
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** Название: обрезаем, пустое → null (сброс), длиннее 200 → отказ. */
export function parseProductTitle(raw: unknown): ParseResult<string | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null }

  const text = String(raw).trim().replace(/\s+/g, ' ')
  if (!text) return { ok: true, value: null }
  if (text.length > MAX_PRODUCT_TITLE_LENGTH) {
    return { ok: false, error: `Название товара длиннее ${MAX_PRODUCT_TITLE_LENGTH} символов` }
  }

  return { ok: true, value: text }
}

/**
 * Цена: принимает «2 990», «2990,50», 2990. Пустое → null.
 * Отрицательные, нечисловые и слишком большие значения отбрасываются.
 */
export function parseProductPrice(raw: unknown): ParseResult<number | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null }

  if (typeof raw === 'string' && !raw.trim()) return { ok: true, value: null }

  const normalized =
    typeof raw === 'number' ? raw : Number(String(raw).replace(/[\s\u00A0]/g, '').replace(',', '.'))

  if (!Number.isFinite(normalized)) {
    return { ok: false, error: 'Цена должна быть числом' }
  }
  if (normalized < 0) {
    return { ok: false, error: 'Цена не может быть отрицательной' }
  }
  if (normalized >= MAX_PRODUCT_PRICE) {
    return { ok: false, error: 'Слишком большая цена' }
  }

  return { ok: true, value: Math.round(normalized * 100) / 100 }
}

/**
 * Ссылка на фото: только `https://`. `http`, `data:`, `javascript:` и
 * учётные данные в URL не пропускаем — картинку грузит браузер зрителя.
 */
export function isAllowedImageUrl(value: string | null | undefined): boolean {
  if (!value) return false
  const text = value.trim()
  if (!text || text.length > MAX_PRODUCT_IMAGE_URL_LENGTH) return false

  let parsed: URL
  try {
    parsed = new URL(text)
  } catch {
    return false
  }

  if (parsed.protocol !== 'https:') return false
  if (parsed.username || parsed.password) return false
  if (!parsed.hostname.includes('.')) return false

  return true
}

export function parseProductImageUrl(raw: unknown): ParseResult<string | null> {
  if (raw === null || raw === undefined) return { ok: true, value: null }

  const text = String(raw).trim()
  if (!text) return { ok: true, value: null }
  if (!isAllowedImageUrl(text)) {
    return { ok: false, error: 'Ссылка на фото должна начинаться с https://' }
  }

  return { ok: true, value: text }
}

/** Все три поля сразу: первая ошибка возвращается, успех — объект для записи. */
export function parseProductOverride(raw: {
  title?: unknown
  price?: unknown
  imageUrl?: unknown
}): ParseResult<ProductOverrideInput> {
  const title = parseProductTitle(raw.title)
  if (!title.ok) return title

  const price = parseProductPrice(raw.price)
  if (!price.ok) return price

  const imageUrl = parseProductImageUrl(raw.imageUrl)
  if (!imageUrl.ok) return imageUrl

  return { ok: true, value: { title: title.value, price: price.value, imageUrl: imageUrl.value } }
}

/** Есть ли что записывать: все поля пустые — запрос бессмысленный. */
export function isEmptyProductOverride(value: ProductOverrideInput): boolean {
  return value.title === null && value.price === null && value.imageUrl === null
}
