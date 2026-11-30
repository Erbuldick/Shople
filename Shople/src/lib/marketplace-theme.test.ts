import { describe, it, expect } from 'vitest'
import { MARKETPLACE_THEMES, UNKNOWN_MARKETPLACE_THEME, marketplaceTheme } from './marketplace-theme'

/** Относительная яркость цвета в формате #RRGGBB (WCAG 2.1). */
function luminance(hex: string): number {
  const value = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const channel = parseInt(value.slice(offset, offset + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Контраст текста бейджа к тёмному фону панели (#0b0b0c). */
function contrast(hex: string, background = '#0b0b0c'): number {
  const a = luminance(hex)
  const b = luminance(background)
  const [light, dark] = a > b ? [a, b] : [b, a]
  return (light + 0.05) / (dark + 0.05)
}

describe('marketplaceTheme', () => {
  it('возвращает брендовые названия', () => {
    expect(marketplaceTheme('ozon').label).toBe('Ozon')
    expect(marketplaceTheme('wb').label).toBe('Wildberries')
    expect(marketplaceTheme('yandex').label).toBe('Яндекс Маркет')
    expect(marketplaceTheme('kaspi').label).toBe('Kaspi')
  })

  it('неизвестный маркетплейс получает общую тему', () => {
    expect(marketplaceTheme(null)).toEqual(UNKNOWN_MARKETPLACE_THEME)
    expect(marketplaceTheme(undefined)).toEqual(UNKNOWN_MARKETPLACE_THEME)
    expect(marketplaceTheme('aliexpress')).toEqual(UNKNOWN_MARKETPLACE_THEME)
    expect(marketplaceTheme('')).toEqual(UNKNOWN_MARKETPLACE_THEME)
  })

  it('у каждой темы есть все поля оформления', () => {
    for (const theme of Object.values(MARKETPLACE_THEMES)) {
      expect(theme.label.length).toBeGreaterThan(0)
      expect(theme.accent).toMatch(/^#[0-9A-Fa-f]{6}$/)
      expect(theme.text).toMatch(/^#[0-9A-Fa-f]{6}$/)
      expect(theme.background).toMatch(/^rgba?\(/)
      expect(theme.border).toMatch(/^rgba?\(/)
    }
  })

  it('текст бейджа читается на тёмном фоне (WCAG AA)', () => {
    for (const [marketplace, theme] of Object.entries(MARKETPLACE_THEMES)) {
      expect(contrast(theme.text), `контраст ${marketplace}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
