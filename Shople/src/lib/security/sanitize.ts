/**
 * Санитизация пользовательского ввода на сервере.
 *
 * Принцип: **валидируем и нормализуем до записи**, а не «чистим при выводе».
 * React экранирует текст сам, поэтому основная задача здесь — не пустить в базу
 * управляющие символы, неограниченные длины и HTML там, где его быть не должно
 * (email, username), а также отсечь попытки «сломать» JSON-LD и письма.
 */

/** Управляющие символы, кроме таба и перевода строки. */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

/** Нулевой ширины и прочие невидимые форматирующие символы. */
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g

/** Похоже ли на HTML/скрипт: тег, сущность или javascript:-схема. */
export function looksLikeHtml(value: string): boolean {
  return /<\s*\/?\s*[a-z][^>]*>/i.test(value) || /&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(value)
}

export function hasScriptScheme(value: string): boolean {
  return /^\s*(javascript|data|vbscript)\s*:/i.test(value)
}

/** Удаляет управляющие и невидимые символы, оставляя таб и перевод строки. */
export function stripControlChars(value: string): string {
  return value.replace(CONTROL_CHARS, '').replace(INVISIBLE, '')
}

/** Схлопывает переводы строк и повторные пробелы: для однострочных полей. */
export function singleLine(value: string): string {
  return value.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ')
}

/** Обрезает по длине, не разрывая суррогатную пару. */
export function clampText(value: string, max: number): string {
  if (value.length <= max) return value

  let end = max
  const code = value.charCodeAt(end - 1)
  if (code >= 0xd800 && code <= 0xdbff) end -= 1

  return value.slice(0, end)
}

/**
 * Текст для хранения: без управляющих символов, с обрезкой и тримом.
 * HTML **не вырезаем** — React экранирует при выводе, а вырезание ломает
 * легитимный текст вроде «lamp < 2 kg».
 */
export function sanitizeText(
  value: unknown,
  options: { max: number; multiline?: boolean } = { max: 2000 }
): string {
  if (typeof value !== 'string') return ''

  let text = stripControlChars(value)
  if (!options.multiline) text = singleLine(text)

  return clampText(text.trim(), options.max)
}

/** Email: трим, нижний регистр, без управляющих символов. */
export function normalizeEmail(value: unknown): string {
  if (typeof value !== 'string') return ''
  return singleLine(stripControlChars(value)).trim().toLowerCase()
}

/**
 * Проверка адреса почты: одна `@`, домен с точкой, длина в разумных пределах,
 * без пробелов и HTML. Регулярка намеренно простая — окончательно адрес
 * проверяет Supabase при отправке письма.
 */
export function isValidEmail(value: string): boolean {
  if (!value || value.length > 254) return false
  if (value.includes(' ')) return false
  if (looksLikeHtml(value) || hasScriptScheme(value)) return false

  const parts = value.split('@')
  if (parts.length !== 2) return false

  const [local, domain] = parts
  if (!local || local.length > 64) return false
  if (!domain || domain.length > 255) return false
  if (!domain.includes('.')) return false
  if (domain.startsWith('.') || domain.endsWith('.')) return false

  return /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(local) && /^[a-z0-9.-]+$/i.test(domain)
}

/** Username: латиница, цифры, подчёркивание и точка; 3–32 символа. */
export function isValidUsername(value: string): boolean {
  return /^[a-z0-9_.]{3,32}$/i.test(value)
}
