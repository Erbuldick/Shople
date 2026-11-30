import { describe, it, expect } from 'vitest'
import {
  detectMarketplace,
  extractProductId,
  isKnownMarketplace,
  isPlausibleProductId,
} from './marketplace'

describe('detectMarketplace', () => {
  it('определяет Wildberries', () => {
    expect(detectMarketplace('https://www.wildberries.ru/catalog/123/detail.aspx')).toBe('wb')
  })

  it('определяет Wildberries по wb.ru', () => {
    expect(detectMarketplace('https://wb.ru/catalog/123')).toBe('wb')
  })

  it('определяет Ozon', () => {
    expect(detectMarketplace('https://www.ozon.ru/product/naushniki-12345678/')).toBe('ozon')
  })

  it('определяет Яндекс Маркет', () => {
    expect(detectMarketplace('https://market.yandex.ru/product--12345678')).toBe('yandex')
  })

  it('определяет Kaspi', () => {
    expect(detectMarketplace('https://kaspi.kz/shop/p/12345678/')).toBe('kaspi')
  })

  it('не зависит от регистра', () => {
    expect(detectMarketplace('HTTPS://WWW.WILDBERRIES.RU/CATALOG/1')).toBe('wb')
  })

  it('для неизвестного домена возвращает wb (fallback)', () => {
    expect(detectMarketplace('https://example.com/product/1')).toBe('wb')
  })

  // Регрессия: enum БД не содержит aliexpress — функция не должна его возвращать
  it('никогда не возвращает значение вне enum', () => {
    const allowed = ['wb', 'ozon', 'yandex', 'kaspi']
    for (const url of [
      'https://aliexpress.ru/item/1',
      'https://amazon.com/dp/1',
      'https://example.org',
    ]) {
      expect(allowed).toContain(detectMarketplace(url))
    }
  })
})

describe('extractProductId', () => {
  it('WB: /catalog/<id>/detail.aspx', () => {
    expect(
      extractProductId('https://www.wildberries.ru/catalog/12345678/detail.aspx', 'wb')
    ).toBe('12345678')
  })

  it('Ozon: числовой id из slug', () => {
    expect(
      extractProductId('https://www.ozon.ru/product/naushniki-1234567890/', 'ozon')
    ).toBe('1234567890')
  })

  it('Ozon: slug без цифр возвращается целиком', () => {
    expect(extractProductId('https://www.ozon.ru/product/abc-def/', 'ozon')).toBe('abc-def')
  })

  it('Яндекс: id из product--<id>', () => {
    expect(
      extractProductId('https://market.yandex.ru/product--naushniki/12345678', 'yandex')
    ).toBe('12345678')
  })

  it('Kaspi: id после /p/', () => {
    expect(extractProductId('https://kaspi.kz/shop/p/12345678/', 'kaspi')).toBe('12345678')
  })

  it('отбрасывает query и hash', () => {
    expect(
      extractProductId('https://www.wildberries.ru/catalog/999/detail.aspx?target=x#y', 'wb')
    ).toBe('999')
  })
})

describe('isKnownMarketplace', () => {
  it('принимает значения enum', () => {
    for (const v of ['wb', 'ozon', 'yandex', 'kaspi']) {
      expect(isKnownMarketplace(v)).toBe(true)
    }
  })

  it('отклоняет прочее', () => {
    for (const v of ['aliexpress', '', 'WB', null]) {
      expect(isKnownMarketplace(v as string | null)).toBe(false)
    }
  })
})

describe('isPlausibleProductId', () => {
  it('принимает обычные id', () => {
    for (const id of ['12345678', 'abc-def', 'abc_def', '1']) {
      expect(isPlausibleProductId(id)).toBe(true)
    }
  })

  it('отклоняет хост вместо id', () => {
    // `https://ozon.ru` проходил allowlist, а хвостом ссылки оказывался домен
    expect(isPlausibleProductId('ozon.ru')).toBe(false)
    expect(isPlausibleProductId('detail.aspx')).toBe(false)
  })

  it('отклоняет пустое, слишком длинное и с пробелами', () => {
    expect(isPlausibleProductId('')).toBe(false)
    expect(isPlausibleProductId('   ')).toBe(false)
    expect(isPlausibleProductId(null)).toBe(false)
    expect(isPlausibleProductId(undefined)).toBe(false)
    expect(isPlausibleProductId('a'.repeat(65))).toBe(false)
    expect(isPlausibleProductId('a b')).toBe(false)
  })
})
