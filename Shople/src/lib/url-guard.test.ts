import { describe, it, expect } from 'vitest'
import { isAllowedProductUrl, isAllowedProductHost } from './url-guard'

describe('isAllowedProductHost', () => {
  it('разрешает корневые домены маркетплейсов', () => {
    expect(isAllowedProductHost('wildberries.ru')).toBe(true)
    expect(isAllowedProductHost('ozon.ru')).toBe(true)
    expect(isAllowedProductHost('market.yandex.ru')).toBe(true)
    expect(isAllowedProductHost('kaspi.kz')).toBe(true)
  })

  it('разрешает поддомены', () => {
    expect(isAllowedProductHost('www.wildberries.ru')).toBe(true)
    expect(isAllowedProductHost('m.ozon.ru')).toBe(true)
  })

  it('не допускает домен, содержащий маркетплейс как подстроку', () => {
    expect(isAllowedProductHost('ozon.ru.evil.com')).toBe(false)
    expect(isAllowedProductHost('notozon.ru')).toBe(false)
    expect(isAllowedProductHost('wildberries.ru.evil.io')).toBe(false)
  })
})

describe('isAllowedProductUrl', () => {
  it('принимает нормальные ссылки маркетплейсов', () => {
    expect(isAllowedProductUrl('https://www.wildberries.ru/catalog/123/detail.aspx')).toBe(true)
    expect(isAllowedProductUrl('https://www.ozon.ru/product/naushniki-123/')).toBe(true)
    expect(isAllowedProductUrl('https://market.yandex.ru/product--123')).toBe(true)
    expect(isAllowedProductUrl('https://kaspi.kz/shop/p/123/')).toBe(true)
  })

  it('принимает http (не только https)', () => {
    expect(isAllowedProductUrl('http://ozon.ru/product/1/')).toBe(true)
  })

  it('отвергает чужие домены', () => {
    expect(isAllowedProductUrl('https://evil.com/product/1')).toBe(false)
    expect(isAllowedProductUrl('https://ozon.ru.evil.com/product/1')).toBe(false)
    expect(isAllowedProductUrl('https://notozon.ru/1')).toBe(false)
  })

  it('отвергает опасные схемы', () => {
    expect(isAllowedProductUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedProductUrl('data:text/html,<script>alert(1)</script>')).toBe(false)
    expect(isAllowedProductUrl('file:///etc/passwd')).toBe(false)
  })

  it('отвергает сроку с учётными данными', () => {
    expect(isAllowedProductUrl('https://user:pass@ozon.ru/product/1')).toBe(false)
  })

  it('отвергает пустые и мусорные значения', () => {
    expect(isAllowedProductUrl('')).toBe(false)
    expect(isAllowedProductUrl(null)).toBe(false)
    expect(isAllowedProductUrl(undefined)).toBe(false)
    expect(isAllowedProductUrl('   ')).toBe(false)
    expect(isAllowedProductUrl('not a url')).toBe(false)
    expect(isAllowedProductUrl('//ozon.ru/product/1')).toBe(false)
  })

  it('обрезает пробелы по краям', () => {
    expect(isAllowedProductUrl('  https://ozon.ru/product/1/  ')).toBe(true)
  })
})
