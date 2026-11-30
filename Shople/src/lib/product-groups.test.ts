import { describe, it, expect } from 'vitest'
import { groupProductsByMarketplace, marketplaceGroupLabel } from './product-groups'

const ozon = (id: string) => ({ id, marketplace: 'ozon' })
const wb = (id: string) => ({ id, marketplace: 'wb' })
const yandex = (id: string) => ({ id, marketplace: 'yandex' })
const unknown = (id: string) => ({ id, marketplace: null })

describe('groupProductsByMarketplace', () => {
  it('группирует по маркетплейсам и сохраняет порядок внутри группы', () => {
    const groups = groupProductsByMarketplace([ozon('a'), ozon('b'), wb('c')])

    expect(groups).toHaveLength(2)
    expect(groups[0].marketplace).toBe('ozon')
    expect(groups[0].items.map((i) => i.id)).toEqual(['a', 'b'])
    expect(groups[1].marketplace).toBe('wb')
    expect(groups[1].label).toBe('Wildberries')
  })

  it('порядок групп — по первому товару автора', () => {
    const groups = groupProductsByMarketplace([wb('a'), ozon('b'), wb('c')])

    expect(groups.map((g) => g.marketplace)).toEqual(['wb', 'ozon'])
    expect(groups[0].items.map((i) => i.id)).toEqual(['a', 'c'])
  })

  it('один товар — одна группа (облачко рисуется всегда)', () => {
    const groups = groupProductsByMarketplace([ozon('a')])
    expect(groups).toHaveLength(1)
    expect(groups[0].items).toHaveLength(1)
  })

  it('товары без маркетплейса уходят в последнюю группу', () => {
    const groups = groupProductsByMarketplace([unknown('x'), ozon('a'), unknown('y')])

    expect(groups.map((g) => g.marketplace)).toEqual(['ozon', null])
    expect(groups[1].label).toBe('Другой магазин')
    expect(groups[1].items.map((i) => i.id)).toEqual(['x', 'y'])
  })

  it('неизвестный код маркетплейса считается «другим»', () => {
    const groups = groupProductsByMarketplace([{ id: 'a', marketplace: 'aliexpress' }])
    expect(groups).toHaveLength(1)
    expect(groups[0].marketplace).toBeNull()
  })

  it('пустой список и мусор на входе', () => {
    expect(groupProductsByMarketplace([])).toEqual([])
    expect(groupProductsByMarketplace(null)).toEqual([])
    expect(groupProductsByMarketplace(undefined)).toEqual([])
  })

  it('все маркетплейсы вперемешку дают четыре облачка', () => {
    const groups = groupProductsByMarketplace([
      yandex('y'),
      ozon('o'),
      wb('w'),
      { id: 'k', marketplace: 'kaspi' },
      ozon('o2'),
    ])

    expect(groups.map((g) => g.marketplace)).toEqual(['yandex', 'ozon', 'wb', 'kaspi'])
    expect(groups[1].items.map((i) => i.id)).toEqual(['o', 'o2'])
  })
})

describe('marketplaceGroupLabel', () => {
  it('склоняет число товаров', () => {
    expect(marketplaceGroupLabel({ marketplace: 'ozon', label: 'Ozon', items: [1] })).toBe(
      'Товары Ozon, 1 товар'
    )
    expect(marketplaceGroupLabel({ marketplace: 'ozon', label: 'Ozon', items: [1, 2] })).toBe(
      'Товары Ozon, 2 товара'
    )
    expect(
      marketplaceGroupLabel({ marketplace: 'ozon', label: 'Ozon', items: [1, 2, 3, 4, 5] })
    ).toBe('Товары Ozon, 5 товаров')
  })
})
