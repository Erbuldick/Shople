import { describe, it, expect } from 'vitest'
import { plural, pluralize, PLURAL_FORMS } from './plural'

describe('plural', () => {
  it('выбирает форму по последней цифре', () => {
    expect(plural(1, ['товар', 'товара', 'товаров'])).toBe('товар')
    expect(plural(2, ['товар', 'товара', 'товаров'])).toBe('товара')
    expect(plural(4, ['товар', 'товара', 'товаров'])).toBe('товара')
    expect(plural(5, ['товар', 'товара', 'товаров'])).toBe('товаров')
    expect(plural(0, ['товар', 'товара', 'товаров'])).toBe('товаров')
  })

  it('11–14 всегда «много»', () => {
    expect(plural(11, ['товар', 'товара', 'товаров'])).toBe('товаров')
    expect(plural(12, ['товар', 'товара', 'товаров'])).toBe('товаров')
    expect(plural(14, ['товар', 'товара', 'товаров'])).toBe('товаров')
  })

  it('двузначные с 1 на конце — «один»', () => {
    expect(plural(21, ['просмотр', 'просмотра', 'просмотров'])).toBe('просмотр')
    expect(plural(101, ['просмотр', 'просмотра', 'просмотров'])).toBe('просмотр')
    expect(plural(111, ['просмотр', 'просмотра', 'просмотров'])).toBe('просмотров')
    expect(plural(122, ['просмотр', 'просмотра', 'просмотров'])).toBe('просмотра')
  })

  it('отрицательные числа дают ту же форму, что положительные', () => {
    expect(plural(-1, ['товар', 'товара', 'товаров'])).toBe('товар')
    expect(plural(-3, ['товар', 'товара', 'товаров'])).toBe('товара')
  })

  it('дробное число округляется до целого', () => {
    expect(plural(1.9, ['товар', 'товара', 'товаров'])).toBe('товар')
  })

  it('pluralize склеивает число и слово', () => {
    expect(pluralize(1, PLURAL_FORMS.views)).toBe('1 просмотр')
    expect(pluralize(5, PLURAL_FORMS.products)).toBe('5 товаров')
    expect(pluralize(2, PLURAL_FORMS.comments)).toBe('2 комментария')
  })

  it('«видео» не склоняется', () => {
    expect(pluralize(1, PLURAL_FORMS.videos)).toBe('1 видео')
    expect(pluralize(7, PLURAL_FORMS.videos)).toBe('7 видео')
  })
})
