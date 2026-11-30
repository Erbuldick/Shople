import { isKnownMarketplace, type Marketplace } from './marketplace'
import { marketplaceTheme } from './marketplace-theme'

/**
 * Группировка товаров по маркетплейсам для облачков.
 *
 * Порядок групп — по первому товару автора: массив уже отсортирован по
 * `position` в `mapVideoProducts`, поэтому порядок появления маркетплейса и есть
 * авторский замысел («первый товар — главный»). Внутри группы порядок входа
 * сохраняется. Товары без известного маркетплейса собираются в последнюю
 * группу, чтобы не теряться.
 */
export interface MarketplaceGroup<T> {
  /** `null` — маркетплейс неизвестен (группа «Другой магазин»). */
  marketplace: Marketplace | null
  label: string
  items: T[]
}

interface WithMarketplace {
  marketplace?: string | null
}

export function groupProductsByMarketplace<T extends WithMarketplace>(
  items: T[] | null | undefined
): MarketplaceGroup<T>[] {
  const list = Array.isArray(items) ? items : []

  const groups = new Map<Marketplace | null, MarketplaceGroup<T>>()
  const unknown: T[] = []

  for (const item of list) {
    const raw = item?.marketplace ?? null

    if (!isKnownMarketplace(raw ?? null)) {
      unknown.push(item)
      continue
    }

    const marketplace = raw as Marketplace
    const existing = groups.get(marketplace)

    if (existing) {
      existing.items.push(item)
      continue
    }

    groups.set(marketplace, {
      marketplace,
      label: marketplaceTheme(marketplace).label,
      items: [item],
    })
  }

  const result = Array.from(groups.values())

  if (unknown.length > 0) {
    result.push({
      marketplace: null,
      label: marketplaceTheme(null).label,
      items: unknown,
    })
  }

  return result
}

/**
 * Подпись для скринридера: «Товары Ozon, 2».
 * Число нужно, чтобы группа читалась осмысленно, а не «группа».
 */
export function marketplaceGroupLabel(group: MarketplaceGroup<unknown>): string {
  const count = group.items.length
  const noun = count === 1 ? 'товар' : count < 5 ? 'товара' : 'товаров'
  return `Товары ${group.label}, ${count} ${noun}`
}
