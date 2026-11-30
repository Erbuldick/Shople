import { describe, it, expect } from 'vitest'
import { nextProductPosition, remainingProductSlots } from './products'
import { MAX_PRODUCTS_PER_VIDEO } from '@/lib/constants'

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
  it('считает остаток до лимита', () => {
    expect(remainingProductSlots(0)).toBe(MAX_PRODUCTS_PER_VIDEO)
    expect(remainingProductSlots(3)).toBe(MAX_PRODUCTS_PER_VIDEO - 3)
  })

  it('не уходит в минус', () => {
    expect(remainingProductSlots(MAX_PRODUCTS_PER_VIDEO)).toBe(0)
    expect(remainingProductSlots(99)).toBe(0)
  })
})
