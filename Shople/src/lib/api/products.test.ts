import { describe, it, expect } from 'vitest'
import { limitProductsPerMarketplace, nextProductPosition, remainingProductSlots } from './products'
import { MAX_PRODUCTS_PER_MARKETPLACE } from '@/lib/constants'

describe('nextProductPosition', () => {
  it('первый товар встаёт на позицию 0', () => {
    expect(nextProductPosition([])).toBe(0)
  })

  it('продолжает после самого большого position', () => {
    expect(nextProductPosition([{ position: 0 }, { position: 1 }])).toBe(2)
  })

  it('не полагается на порядок строк и дырки', () => {
    expect(nextProductPosition([{ position: 5 }, { position: 2 }])).toBe(6)
  })

  it('пустой position считается нулём', () => {
    expect(nextProductPosition([{ position: null }, {}])).toBe(1)
  })

  it('мусор в position не ломает вычисление', () => {
    expect(nextProductPosition([{ position: Number.NaN as unknown as number }])).toBe(0)
  })
})

describe('remainingProductSlots', () => {
  it('считает остаток внутри маркетплейса', () => {
    expect(remainingProductSlots(0)).toBe(MAX_PRODUCTS_PER_MARKETPLACE)
    expect(remainingProductSlots(3)).toBe(MAX_PRODUCTS_PER_MARKETPLACE - 3)
  })

  it('не уходит в минус', () => {
    expect(remainingProductSlots(MAX_PRODUCTS_PER_MARKETPLACE)).toBe(0)
    expect(remainingProductSlots(99)).toBe(0)
  })

  it('принимает свой лимит', () => {
    expect(remainingProductSlots(2, 3)).toBe(1)
  })
})

describe('limitProductsPerMarketplace', () => {
  const item = (id: string, marketplace: 'ozon' | 'wb' | 'yandex' | 'kaspi') => ({ id, marketplace })

  it('пропускает до пяти товаров каждого маркетплейса', () => {
    const input = [
      ...Array.from({ length: 7 }, (_, i) => item(`o${i}`, 'ozon')),
      ...Array.from({ length: 3 }, (_, i) => item(`w${i}`, 'wb')),
    ]

    const result = limitProductsPerMarketplace(input)

    expect(result.filter((r) => r.marketplace === 'ozon')).toHaveLength(5)
    expect(result.filter((r) => r.marketplace === 'wb')).toHaveLength(3)
    expect(result).toHaveLength(8)
  })

  it('сохраняет порядок и режет лишнее в конце группы', () => {
    const input = Array.from({ length: 8 }, (_, i) => item(`o${i}`, 'ozon'))

    const result = limitProductsPerMarketplace(input)

    expect(result.map((r) => r.id)).toEqual(['o0', 'o1', 'o2', 'o3', 'o4'])
  })

  it('каждый маркетплейс считается отдельно', () => {
    const input = [
      ...Array.from({ length: 5 }, (_, i) => item(`o${i}`, 'ozon')),
      ...Array.from({ length: 5 }, (_, i) => item(`w${i}`, 'wb')),
      ...Array.from({ length: 5 }, (_, i) => item(`y${i}`, 'yandex')),
      ...Array.from({ length: 5 }, (_, i) => item(`k${i}`, 'kaspi')),
    ]

    expect(limitProductsPerMarketplace(input)).toHaveLength(20)
  })

  it('пустой список', () => {
    expect(limitProductsPerMarketplace([])).toEqual([])
  })
})
