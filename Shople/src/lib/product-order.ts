import { isKnownMarketplace } from './marketplace'

/**
 * Порядок товаров видео.
 *
 * Стрелки двигают товар в **общем** списке, а не в пределах своего облачка:
 * облачка строятся по первому товару группы (спека 0030), поэтому только общий
 * порядок позволяет поднять маркетплейс выше другого. Относительный порядок
 * товаров одного маркетплейса при этом не меняется, если переставлять соседей
 * из других облачков.
 */
interface WithMarketplace {
  id: string
  marketplace?: string | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Индекс товара в списке; -1 — нет такого. */
function indexOf(items: WithMarketplace[], id: string): number {
  return items.findIndex((item) => item.id === id)
}

/** Можно ли поднять/опустить товар в общем порядке. */
export function canMove(items: WithMarketplace[], id: string, direction: 'up' | 'down'): boolean {
  const index = indexOf(items, id)
  if (index === -1) return false
  return direction === 'up' ? index > 0 : index < items.length - 1
}

/**
 * Новый массив с переставленным товаром.
 * `null` — двигать некуда (край списка или товара нет).
 */
export function moveProduct<T extends WithMarketplace>(
  items: T[],
  id: string,
  direction: 'up' | 'down'
): T[] | null {
  const index = indexOf(items, id)
  if (index === -1) return null

  const target = direction === 'up' ? index - 1 : index + 1
  if (target < 0 || target >= items.length) return null

  const next = [...items]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

/**
 * Проверка списка для сервера: непустой массив UUID без дублей.
 * Соответствие набору связей видео проверяется отдельно — здесь только форма.
 */
export function isValidOrder(order: unknown, limit: number): order is string[] {
  if (!Array.isArray(order)) return false
  if (order.length === 0 || order.length > limit) return false

  const seen = new Set<string>()
  for (const value of order) {
    if (typeof value !== 'string' || !UUID.test(value)) return false
    if (seen.has(value)) return false
    seen.add(value)
  }

  return true
}

/**
 * Порядок облачков после перестановки: по первому товару группы.
 * Экспортируется для тестов и для объяснения поведения в спеке.
 */
export function marketplaceFirstIndex(
  items: Array<{ marketplace?: string | null }>
): Map<string | null, number> {
  const firsts = new Map<string | null, number>()

  items.forEach((item, index) => {
    const raw = item?.marketplace ?? null
    const key = isKnownMarketplace(raw) ? raw : null
    if (!firsts.has(key)) firsts.set(key, index)
  })

  return firsts
}
