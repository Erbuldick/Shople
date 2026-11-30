import { describe, it, expect } from 'vitest'
import {
  isAllowedImageUrl,
  isEmptyProductOverride,
  parseProductImageUrl,
  parseProductOverride,
  parseProductPrice,
  parseProductTitle,
  MAX_PRODUCT_TITLE_LENGTH,
} from './product-input'

describe('parseProductTitle', () => {
  it('обрезает пробелы и схлопывает повторы', () => {
    expect(parseProductTitle('  Фито   лампа  ')).toEqual({ ok: true, value: 'Фито лампа' })
  })

  it('пустое значение — сброс оверрайда', () => {
    expect(parseProductTitle('')).toEqual({ ok: true, value: null })
    expect(parseProductTitle('   ')).toEqual({ ok: true, value: null })
    expect(parseProductTitle(null)).toEqual({ ok: true, value: null })
    expect(parseProductTitle(undefined)).toEqual({ ok: true, value: null })
  })

  it('слишком длинное название отклоняется', () => {
    const result = parseProductTitle('я'.repeat(MAX_PRODUCT_TITLE_LENGTH + 1))
    expect(result.ok).toBe(false)
  })

  it('ровно на границе — принимается', () => {
    expect(parseProductTitle('я'.repeat(MAX_PRODUCT_TITLE_LENGTH))).toEqual({
      ok: true,
      value: 'я'.repeat(MAX_PRODUCT_TITLE_LENGTH),
    })
  })
})

describe('parseProductPrice', () => {
  it('принимает число, пробелы и запятую', () => {
    expect(parseProductPrice(2990)).toEqual({ ok: true, value: 2990 })
    expect(parseProductPrice('2 990')).toEqual({ ok: true, value: 2990 })
    expect(parseProductPrice('2990,50')).toEqual({ ok: true, value: 2990.5 })
    expect(parseProductPrice('  ')).toEqual({ ok: true, value: null })
    expect(parseProductPrice(null)).toEqual({ ok: true, value: null })
  })

  it('ноль — валидная цена', () => {
    expect(parseProductPrice(0)).toEqual({ ok: true, value: 0 })
  })

  it('отрицательные, нечисловые и огромные значения отклоняются', () => {
    expect(parseProductPrice(-1).ok).toBe(false)
    expect(parseProductPrice('дорого').ok).toBe(false)
    expect(parseProductPrice(1_000_000_000).ok).toBe(false)
  })

  it('округляет до копеек', () => {
    expect(parseProductPrice(10.999)).toEqual({ ok: true, value: 11 })
  })
})

describe('isAllowedImageUrl', () => {
  it('пропускает https со доменом', () => {
    expect(isAllowedImageUrl('https://cdn.example.com/a.jpg')).toBe(true)
    expect(isAllowedImageUrl('https://images.ozon.ru/a.png?v=2')).toBe(true)
  })

  it('не пропускает http, data, javascript и учётные данные', () => {
    expect(isAllowedImageUrl('http://cdn.example.com/a.jpg')).toBe(false)
    expect(isAllowedImageUrl('data:image/png;base64,AAAA')).toBe(false)
    expect(isAllowedImageUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedImageUrl('https://user:pass@cdn.example.com/a.jpg')).toBe(false)
    expect(isAllowedImageUrl('https://localhost/a.jpg')).toBe(false)
  })

  it('пустые и слишком длинные значения не проходят', () => {
    expect(isAllowedImageUrl('')).toBe(false)
    expect(isAllowedImageUrl(null)).toBe(false)
    expect(isAllowedImageUrl(`https://cdn.example.com/${'a'.repeat(2048)}.jpg`)).toBe(false)
  })
})

describe('parseProductImageUrl', () => {
  it('пустое значение — сброс', () => {
    expect(parseProductImageUrl('')).toEqual({ ok: true, value: null })
    expect(parseProductImageUrl(null)).toEqual({ ok: true, value: null })
  })

  it('http отклоняется с понятным текстом', () => {
    const result = parseProductImageUrl('http://cdn.example.com/a.jpg')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/https/i)
  })
})

describe('parseProductOverride', () => {
  it('собирает все три поля', () => {
    expect(
      parseProductOverride({
        title: ' Лампа ',
        price: '1 990',
        imageUrl: 'https://cdn.example.com/a.jpg',
      })
    ).toEqual({
      ok: true,
      value: { title: 'Лампа', price: 1990, imageUrl: 'https://cdn.example.com/a.jpg' },
    })
  })

  it('возвращает первую ошибку', () => {
    const result = parseProductOverride({ title: '', price: 'abc', imageUrl: '' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/цен/i)
  })

  it('всё пустое — пустой оверрайд', () => {
    const result = parseProductOverride({})
    expect(result.ok).toBe(true)
    if (result.ok) expect(isEmptyProductOverride(result.value)).toBe(true)
  })
})
