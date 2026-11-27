import { describe, it, expect } from 'vitest'
import {
  VIDEO_CATEGORIES,
  isKnownCategory,
  categoryLabel,
} from './categories'

describe('VIDEO_CATEGORIES', () => {
  it('содержит семь категорий', () => {
    expect(VIDEO_CATEGORIES).toHaveLength(7)
  })

  it('не содержит дубликатов id', () => {
    const ids = VIDEO_CATEGORIES.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('все категории имеют непустые id и label', () => {
    for (const category of VIDEO_CATEGORIES) {
      expect(category.id.length).toBeGreaterThan(0)
      expect(category.label.length).toBeGreaterThan(0)
    }
  })
})

describe('isKnownCategory', () => {
  it('возвращает true для известной категории', () => {
    expect(isKnownCategory('fashion')).toBe(true)
  })

  it('возвращает false для неизвестной категории', () => {
    expect(isKnownCategory('unknown')).toBe(false)
  })

  it('возвращает false для null, undefined и пустой строки', () => {
    expect(isKnownCategory(null)).toBe(false)
    expect(isKnownCategory(undefined)).toBe(false)
    expect(isKnownCategory('')).toBe(false)
  })
})

describe('categoryLabel', () => {
  it('возвращает подпись известной категории', () => {
    expect(categoryLabel('fashion')).toBe('Мода')
    expect(categoryLabel('tech')).toBe('Технологии')
  })

  it('возвращает null для неизвестной категории', () => {
    expect(categoryLabel('unknown')).toBeNull()
  })

  it('возвращает null для пустых значений', () => {
    expect(categoryLabel(null)).toBeNull()
    expect(categoryLabel(undefined)).toBeNull()
    expect(categoryLabel('')).toBeNull()
  })
})
