import { describe, it, expect } from 'vitest'
import {
  isAllowedAffiliateHost,
  isAllowedAffiliateUrl,
  isAllowedProductUrl,
  isAllowedProductHost,
} from './url-guard'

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

describe('партнёрские ссылки Mobzio', () => {
  it('разрешает домены провайдера и поддомены', () => {
    expect(isAllowedAffiliateHost('mobz.site')).toBe(true)
    expect(isAllowedAffiliateHost('brand.mobz.site')).toBe(true)
    expect(isAllowedAffiliateHost('mobz.market')).toBe(true)
    expect(isAllowedAffiliateHost('myshop.mobz.market')).toBe(true)
  })

  it('не допускает подделку суффиксом', () => {
    expect(isAllowedAffiliateHost('mobz.site.evil.com')).toBe(false)
    expect(isAllowedAffiliateHost('notmobz.site')).toBe(false)
    expect(isAllowedAffiliateHost('mobz.site.ru')).toBe(false)
  })

  it('принимает https-ссылку из кабинета', () => {
    expect(isAllowedAffiliateUrl('https://brand.mobz.site/abc123')).toBe(true)
    expect(isAllowedAffiliateUrl('https://myshop.mobz.market/xYz')).toBe(true)
    expect(isAllowedAffiliateUrl('  https://brand.mobz.site/abc123  ')).toBe(true)
  })

  it('отклоняет http: ссылку открывают в приложении маркетплейса', () => {
    expect(isAllowedAffiliateUrl('http://brand.mobz.site/abc')).toBe(false)
  })

  it('отклоняет чужие домены и опасные схемы', () => {
    expect(isAllowedAffiliateUrl('https://evil.com/x')).toBe(false)
    expect(isAllowedAffiliateUrl('https://mobz.site.evil.com/x')).toBe(false)
    expect(isAllowedAffiliateUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedAffiliateUrl('data:text/html,x')).toBe(false)
  })

  it('отклоняет учётные данные в ссылке и пустые значения', () => {
    expect(isAllowedAffiliateUrl('https://u:p@brand.mobz.site/x')).toBe(false)
    expect(isAllowedAffiliateUrl('')).toBe(false)
    expect(isAllowedAffiliateUrl(null)).toBe(false)
    expect(isAllowedAffiliateUrl('   ')).toBe(false)
  })

  it('маркетплейсный allowlist не принимает Mobzio, и наоборот', () => {
    expect(isAllowedProductUrl('https://brand.mobz.site/abc')).toBe(false)
    expect(isAllowedAffiliateUrl('https://www.ozon.ru/product/1/')).toBe(false)
  })
})
