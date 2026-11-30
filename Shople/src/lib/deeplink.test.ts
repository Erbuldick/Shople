import { describe, it, expect } from 'vitest'
import { buildProductUrl, withAttribution } from './deeplink'

describe('buildProductUrl', () => {
  it('партнёрская ссылка приоритетнее канонической', () => {
    expect(
      buildProductUrl({
        affiliateUrl: 'https://brand.mobz.site/abc123',
        deeplink: 'https://www.ozon.ru/product/naushniki-123/',
        marketplace: 'ozon',
        productId: '123',
      })
    ).toBe('https://brand.mobz.site/abc123')
  })

  it('без партнёрской ссылки работает каноническая', () => {
    expect(
      buildProductUrl({
        affiliateUrl: null,
        deeplink: 'https://www.ozon.ru/product/1/',
        marketplace: 'ozon',
        productId: '1',
      })
    ).toBe('https://www.ozon.ru/product/1/')
  })

  it('пустая и неполная партнёрская ссылка игнорируется', () => {
    expect(
      buildProductUrl({ affiliateUrl: '   ', marketplace: 'wb', productId: '1' })
    ).toBe('https://www.wildberries.ru/catalog/1/detail.aspx')

    expect(
      buildProductUrl({ affiliateUrl: 'brand.mobz.site/x', marketplace: 'wb', productId: '1' })
    ).toBe('https://www.wildberries.ru/catalog/1/detail.aspx')
  })

  it('использует ссылку автора, если она задана', () => {
    expect(
      buildProductUrl({
        deeplink: 'https://www.ozon.ru/product/naushniki-123/',
        marketplace: 'ozon',
        productId: '123',
      })
    ).toBe('https://www.ozon.ru/product/naushniki-123/')
  })

  it('игнорирует "#" и строит ссылку по маркетплейсу', () => {
    expect(buildProductUrl({ deeplink: '#', marketplace: 'wb', productId: '555' })).toBe(
      'https://www.wildberries.ru/catalog/555/detail.aspx'
    )
  })

  it('строит ссылку Ozon', () => {
    expect(buildProductUrl({ marketplace: 'ozon', productId: '777' })).toBe(
      'https://www.ozon.ru/product/777/'
    )
  })

  it('строит ссылку Яндекс Маркета', () => {
    expect(buildProductUrl({ marketplace: 'yandex', productId: '888' })).toBe(
      'https://market.yandex.ru/product--888'
    )
  })

  it('строит ссылку Kaspi', () => {
    expect(buildProductUrl({ marketplace: 'kaspi', productId: '999' })).toBe(
      'https://kaspi.kz/shop/p/999/'
    )
  })

  it('возвращает "#", если данных нет', () => {
    expect(buildProductUrl({})).toBe('#')
    expect(buildProductUrl({ marketplace: 'wb', productId: null })).toBe('#')
  })

  it('не принимает неполные ссылки без http', () => {
    expect(buildProductUrl({ deeplink: 'wildberries.ru/x', marketplace: 'wb', productId: '1' })).toBe(
      'https://www.wildberries.ru/catalog/1/detail.aspx'
    )
  })
})

describe('withAttribution', () => {
  it('добавляет utm-метки к домену маркетплейса', () => {
    const url = withAttribution('https://www.wildberries.ru/catalog/1/detail.aspx', 'wb', 'video-1')
    expect(url).toContain('utm_source=shople')
    expect(url).toContain('utm_campaign=video-1')
  })

  it('использует & если в ссылке уже есть query', () => {
    const url = withAttribution('https://ozon.ru/product/1/?a=1', 'ozon')
    expect(url).toContain('?a=1&utm_source=shople')
  })

  it('не дублирует utm_source', () => {
    const original = 'https://www.wildberries.ru/catalog/1/detail.aspx?utm_source=partner'
    expect(withAttribution(original, 'wb')).toBe(original)
  })

  it('не трогает чужие домены (партнёрские редиректы)', () => {
    const original = 'https://partner.example.com/go?to=wb'
    expect(withAttribution(original, 'wb')).toBe(original)
  })

  it('не добавляет UTM к ссылке Mobzio', () => {
    const original = 'https://brand.mobz.site/abc123'
    expect(withAttribution(original, 'ozon', 'video-1')).toBe(original)
  })

  it('возвращает "#" без изменений', () => {
    expect(withAttribution('#', 'wb')).toBe('#')
  })
})
