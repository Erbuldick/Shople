import { describe, it, expect } from 'vitest'
import { canMove, isValidOrder, marketplaceFirstIndex, moveProduct } from './product-order'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const ozon = (n: number) => ({ id: id(n), marketplace: 'ozon' })
const wb = (n: number) => ({ id: id(n), marketplace: 'wb' })

describe('moveProduct', () => {
  it('поднимает товар на позицию выше', () => {
    const next = moveProduct([ozon(1), ozon(2), ozon(3)], id(2), 'up')
    expect(next?.map((i) => i.id)).toEqual([id(2), id(1), id(3)])
  })

  it('опускает товар на позицию ниже', () => {
    const next = moveProduct([ozon(1), ozon(2), ozon(3)], id(2), 'down')
    expect(next?.map((i) => i.id)).toEqual([id(1), id(3), id(2)])
  })

  it('первый товар облачка может подняться выше чужого маркетплейса', () => {
    // Так меняется порядок облачков: WB поднимается над Ozon
    const items = [ozon(1), ozon(2), wb(3)]
    const next = moveProduct(items, id(3), 'up')

    expect(next?.map((i) => i.id)).toEqual([ozon(1).id, id(3), id(2)])
    // облачко WB теперь первое по первому товару? нет: у Ozon первый индекс 0
    expect(marketplaceFirstIndex(next!)?.get('wb')).toBe(1)
  })

  it('поднятие над чужим облачком ставит его первым', () => {
    const items = [wb(1), ozon(2), ozon(3)]
    const next = moveProduct(items, id(2), 'up')

    expect(next?.map((i) => i.id)).toEqual([id(2), id(1), id(3)])
    expect(marketplaceFirstIndex(next!)?.get('ozon')).toBe(0)
    expect(marketplaceFirstIndex(next!)?.get('wb')).toBe(1)
  })

  it('край списка не двигается', () => {
    expect(moveProduct([ozon(1), ozon(2)], id(1), 'up')).toBeNull()
    expect(moveProduct([ozon(1), ozon(2)], id(2), 'down')).toBeNull()
  })

  it('неизвестный id возвращает null', () => {
    expect(moveProduct([ozon(1)], id(42), 'up')).toBeNull()
  })

  it('не мутирует исходный массив', () => {
    const items = [ozon(1), ozon(2)]
    moveProduct(items, id(2), 'up')

    expect(items.map((i) => i.id)).toEqual([id(1), id(2)])
  })

  it('один товар двигать некуда', () => {
    expect(moveProduct([ozon(1)], id(1), 'up')).toBeNull()
    expect(moveProduct([ozon(1)], id(1), 'down')).toBeNull()
  })
})

describe('canMove', () => {
  it('отражает границы списка', () => {
    const items = [ozon(1), ozon(2), wb(3)]

    expect(canMove(items, id(1), 'up')).toBe(false)
    expect(canMove(items, id(1), 'down')).toBe(true)
    expect(canMove(items, id(3), 'up')).toBe(true)
    expect(canMove(items, id(3), 'down')).toBe(false)
  })

  it('неизвестный id — нельзя', () => {
    expect(canMove([ozon(1)], id(99), 'up')).toBe(false)
  })
})

describe('marketplaceFirstIndex', () => {
  it('запоминает первый индекс каждого маркетплейса', () => {
    const firsts = marketplaceFirstIndex([wb(1), ozon(2), wb(3), ozon(4)])

    expect(firsts.get('wb')).toBe(0)
    expect(firsts.get('ozon')).toBe(1)
  })

  it('товары без маркетплейса — отдельный ключ', () => {
    const firsts = marketplaceFirstIndex([{ marketplace: null }, { marketplace: 'ozon' }])

    expect(firsts.get(null)).toBe(0)
    expect(firsts.get('ozon')).toBe(1)
  })
})

describe('isValidOrder', () => {
  it('принимает корректный список', () => {
    expect(isValidOrder([id(1), id(2)], 25)).toBe(true)
  })

  it('отклоняет пустой список, мусор и строки', () => {
    expect(isValidOrder([], 25)).toBe(false)
    expect(isValidOrder(['abc'], 25)).toBe(false)
    expect(isValidOrder('nope', 25)).toBe(false)
    expect(isValidOrder(null, 25)).toBe(false)
    expect(isValidOrder([id(1), 'order'], 25)).toBe(false)
  })

  it('отклоняет дубликаты', () => {
    expect(isValidOrder([id(1), id(1)], 25)).toBe(false)
  })

  it('отклоняет список длиннее лимита', () => {
    const long = Array.from({ length: 26 }, (_, i) => id(i + 1))
    expect(isValidOrder(long, 25)).toBe(false)
  })
})
