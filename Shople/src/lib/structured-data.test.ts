import { describe, it, expect } from 'vitest'
import {
  buildProductJsonLd,
  buildVideoJsonLd,
  escapeJsonLd,
  serializeJsonLd,
} from './structured-data'

const SITE = 'https://shople.example'

const baseVideo = {
  id: 'video-1',
  title: 'Фито-Горыныч',
  description: 'Лампа для рассады',
  hlsUrl: 'https://cdn.example.com/video.m3u8',
  thumbnailUrl: 'https://cdn.example.com/poster.jpg',
  createdAt: '2026-11-30T10:00:00.000Z',
}

describe('buildVideoJsonLd', () => {
  it('собирает VideoObject с абсолютными ссылками', () => {
    const data = buildVideoJsonLd(baseVideo, SITE) as any
    const node = data['@graph'][0]

    expect(data['@context']).toBe('https://schema.org')
    expect(node['@type']).toBe('VideoObject')
    expect(node.name).toBe('Фито-Горыныч')
    expect(node.url).toBe('https://shople.example/video/video-1')
    expect(node.contentUrl).toBe('https://cdn.example.com/video.m3u8')
    expect(node.thumbnailUrl).toEqual(['https://cdn.example.com/poster.jpg'])
    expect(node.uploadDate).toBe('2026-11-30T10:00:00.000Z')
    expect(node.publisher).toMatchObject({ '@type': 'Organization', name: 'Shople' })
  })

  it('опускает отсутствующие обложку и видео, но остаётся валидным', () => {
    const data = buildVideoJsonLd({ ...baseVideo, hlsUrl: null, thumbnailUrl: null }, SITE) as any
    const node = data['@graph'][0]

    expect(node.contentUrl).toBeUndefined()
    expect(node.thumbnailUrl).toBeUndefined()
    expect(node.name).toBe('Фито-Горыныч')
  })

  it('без описания берёт название', () => {
    const data = buildVideoJsonLd({ ...baseVideo, description: null }, SITE) as any
    expect(data['@graph'][0].description).toBe('Фито-Горыныч')
  })

  it('добавляет товары в тот же граф', () => {
    const data = buildVideoJsonLd(
      {
        ...baseVideo,
        products: [
          {
            title: 'Фито-лампа',
            imageUrl: 'https://cdn.example.com/lamp.jpg',
            deeplink: 'https://www.ozon.ru/product/123/',
            priceValue: 2990,
          },
        ],
      },
      SITE
    ) as any

    expect(data['@graph']).toHaveLength(2)
    expect(data['@graph'][1]['@type']).toBe('Product')
    expect(data['@graph'][1].name).toBe('Фито-лампа')
  })

  it('без товаров граф содержит только видео', () => {
    const data = buildVideoJsonLd({ ...baseVideo, products: [] }, SITE) as any
    expect(data['@graph']).toHaveLength(1)
  })
})

describe('buildProductJsonLd', () => {
  it('добавляет offers с ценой и валютой', () => {
    const product = buildProductJsonLd(
      { title: 'Лампа', imageUrl: null, deeplink: 'https://ozon.ru/product/1', priceValue: 2990 },
      SITE
    ) as any

    expect(product.offers).toMatchObject({
      '@type': 'Offer',
      price: '2990.00',
      priceCurrency: 'RUB',
      availability: 'https://schema.org/InStock',
    })
    expect(product.image).toBeUndefined()
  })

  it('без цены offers не добавляется', () => {
    const product = buildProductJsonLd(
      { title: 'Товар Ozon', imageUrl: null, deeplink: null, priceValue: null },
      SITE
    ) as any

    expect(product.offers).toBeUndefined()
    expect(product.url).toBeUndefined()
    expect(product.name).toBe('Товар Ozon')
  })

  it('цена с копейками не теряет точность', () => {
    const product = buildProductJsonLd(
      { title: 'Лампа', imageUrl: null, deeplink: null, priceValue: 1500.5 },
      SITE
    ) as any

    expect(product.offers.price).toBe('1500.50')
  })

  it('нулевая цена остаётся ценой', () => {
    const product = buildProductJsonLd(
      { title: 'Пробник', imageUrl: null, deeplink: null, priceValue: 0 },
      SITE
    ) as any

    expect(product.offers.price).toBe('0.00')
  })
})

describe('escapeJsonLd', () => {
  it('не даёт закрыть <script> названием видео', () => {
    const payload = { name: '</script><script>alert(1)</script>' }
    const serialized = serializeJsonLd(payload)

    expect(serialized).not.toContain('</script>')
    expect(serialized).not.toContain('<script>')
    // Строка при этом остаётся той же после разбора
    expect(JSON.parse(serialized).name).toBe('</script><script>alert(1)</script>')
  })

  it('экранирует амперсанды и разделители строк', () => {
    expect(escapeJsonLd('a&b')).toBe('a\\u0026b')
    expect(escapeJsonLd('a\u2028b')).toBe('a\\u2028b')
  })

  it('не трогает обычный текст', () => {
    expect(escapeJsonLd('Фито-лампа 2 990 ₽')).toBe('Фито-лампа 2 990 ₽')
  })
})
