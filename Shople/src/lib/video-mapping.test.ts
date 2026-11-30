import { describe, it, expect } from 'vitest'
import { formatProductPrice, mapVideoProducts, toFeedProducts } from './video-mapping'

const product = {
  id: 'p1',
  title: 'Кроссовки',
  price: 2990,
  image_url: 'https://cdn/p1.jpg',
  deeplink: 'https://ozon.ru/product/1',
  marketplace: 'ozon',
  product_id: '1',
}

describe('formatProductPrice', () => {
  it('пустая строка вместо null', () => {
    expect(formatProductPrice(null)).toBe('')
    expect(formatProductPrice(undefined)).toBe('')
    expect(formatProductPrice('')).toBe('')
  })

  it('добавляет ₽ один раз', () => {
    expect(formatProductPrice(2990)).toBe('2990 ₽')
    expect(formatProductPrice('2990')).toBe('2990 ₽')
    expect(formatProductPrice('2990 ₽')).toBe('2990 ₽')
  })
})

describe('mapVideoProducts', () => {
  it('сортирует по position', () => {
    const result = mapVideoProducts([
      { position: 2, products: { ...product, id: 'p3', title: 'Третий' } },
      { position: 0, products: { ...product, id: 'p1', title: 'Первый' } },
      { position: 1, products: { ...product, id: 'p2', title: 'Второй' } },
    ])

    expect(result.map((item) => item.id)).toEqual(['p1', 'p2', 'p3'])
  })

  it('отбрасывает связи без товара и товары без id', () => {
    const result = mapVideoProducts([
      { position: 0, products: null },
      { position: 1, products: product },
      { position: 2 },
    ])

    expect(result).toHaveLength(1)
    expect(result[0].id).toBe('p1')
  })

  it('поддерживает массив в products (PostgREST-вложение)', () => {
    const result = mapVideoProducts([{ position: 0, products: [product] }])
    expect(result[0].title).toBe('Кроссовки')
  })

  it('не подставляет неизвестный маркетплейс в enum', () => {
    const result = mapVideoProducts([
      { position: 0, products: { ...product, marketplace: 'aliexpress' } },
    ])
    expect(result[0].marketplace).toBeNull()
  })

  it('пустой вход → пустой массив', () => {
    expect(mapVideoProducts(null)).toEqual([])
    expect(mapVideoProducts(undefined)).toEqual([])
    expect(mapVideoProducts([])).toEqual([])
  })
})

describe('toFeedProducts', () => {
  it('приводит поля к строкам для ленты', () => {
    const [item] = toFeedProducts([
      { position: 0, products: { ...product, price: null, image_url: null, deeplink: null } },
    ])

    expect(item.price).toBe('')
    expect(item.imageUrl).toBe('')
    expect(item.deeplink).toBe('#')
    expect(item.marketplace).toBe('ozon')
    expect(item.productId).toBe('1')
  })
})
