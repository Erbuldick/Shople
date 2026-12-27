import { describe, it, expect } from 'vitest'
import {
  formatProductPrice,
  isPlaceholderProductTitle,
  mapVideoProducts,
  toFeedProducts,
} from './video-mapping'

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

  it('добавляет ₽ один раз и разделяет разряды', () => {
    expect(formatProductPrice(2990)).toBe('2 990 ₽')
    expect(formatProductPrice('2990')).toBe('2 990 ₽')
    expect(formatProductPrice('2990 ₽')).toBe('2990 ₽')
    expect(formatProductPrice(999)).toBe('999 ₽')
    expect(formatProductPrice(1500.5)).toBe('1 500,5 ₽')
  })

  it('отбрасывает отрицательные и нечисловые значения', () => {
    expect(formatProductPrice(-10)).toBe('')
    expect(formatProductPrice('дорого')).toBe('')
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

describe('isPlaceholderProductTitle', () => {
  it('узнаёт заглушку, которую писал upload', () => {
    expect(isPlaceholderProductTitle('Ozon · 3555659673')).toBe(true)
    expect(isPlaceholderProductTitle('Wildberries · 12345678')).toBe(true)
    expect(isPlaceholderProductTitle('Яндекс Маркет · 42')).toBe(true)
    expect(isPlaceholderProductTitle('Kaspi · 7')).toBe(true)
  })

  it('не считает заглушкой настоящие названия и пустоту', () => {
    expect(isPlaceholderProductTitle('Кроссовки')).toBe(false)
    expect(isPlaceholderProductTitle('Ozon · Кроссовки')).toBe(false)
    expect(isPlaceholderProductTitle('Ozon')).toBe(false)
    expect(isPlaceholderProductTitle('')).toBe(true)
    expect(isPlaceholderProductTitle(null)).toBe(true)
  })
})

describe('оверрайды презентации товара', () => {
  const placeholder = { ...product, title: 'Ozon · 3555659673', price: null, image_url: null }

  it('данные связи важнее каталога', () => {
    const [item] = mapVideoProducts([
      {
        position: 0,
        display_title: 'Фито-лампа',
        display_price: 2990,
        display_image_url: 'https://cdn/override.jpg',
        products: placeholder,
      },
    ])

    expect(item.title).toBe('Фито-лампа')
    expect(item.priceLabel).toBe('2 990 ₽')
    expect(item.imageUrl).toBe('https://cdn/override.jpg')
    expect(item.isTitleFallback).toBe(false)
  })

  it('заглушка каталога превращается в «Товар <маркетплейс>»', () => {
    const [item] = mapVideoProducts([{ position: 0, products: placeholder }])

    expect(item.title).toBe('Товар Ozon')
    expect(item.titleForEditor).toBe('')
    expect(item.isTitleFallback).toBe(true)
    expect(item.priceLabel).toBe('')
  })

  it('пустая строка в оверрайде не перекрывает каталог', () => {
    const [item] = mapVideoProducts([
      { position: 0, display_title: '   ', products: product },
    ])

    expect(item.title).toBe('Кроссовки')
    expect(item.titleForEditor).toBe('Кроссовки')
  })

  it('название из каталога показывается, если не заглушка', () => {
    const [item] = mapVideoProducts([{ position: 0, products: product }])
    expect(item.title).toBe('Кроссовки')
    expect(item.priceValue).toBe(2990)
  })

  it('фолбэк без маркетплейса — просто «Товар»', () => {
    const [item] = mapVideoProducts([
      { position: 0, products: { ...placeholder, marketplace: null } },
    ])
    expect(item.title).toBe('Товар')
    expect(item.marketplace).toBeNull()
    expect(item.marketplaceLabel).toBe('')
  })

  it('партнёрская ссылка берётся из связи и переживает пустую строку', () => {
    const [withLink] = mapVideoProducts([
      { position: 0, display_deeplink: 'https://brand.mobz.site/abc', products: product },
    ])
    expect(withLink.affiliateUrl).toBe('https://brand.mobz.site/abc')

    const [without] = mapVideoProducts([
      { position: 0, display_deeplink: '   ', products: product },
    ])
    expect(without.affiliateUrl).toBeNull()
  })

  it('toFeedProducts прокидывает партнёрскую ссылку', () => {
    const [item] = toFeedProducts([
      { position: 0, display_deeplink: 'https://brand.mobz.site/abc', products: product },
    ])
    expect(item.affiliateUrl).toBe('https://brand.mobz.site/abc')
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
