import {
  MARKETPLACE_LABELS,
  isKnownMarketplace,
  type Marketplace,
} from './marketplace'

/**
 * Оформление маркетплейса: брендовый цвет точки, фон и рамка облачка.
 *
 * Один модуль на весь проект, чтобы облачко в ленте, на странице видео и в
 * каталоге выглядело одинаково. Логотипы брендов не используем (товарные
 * знаки, нет ассетов) — только цвет и текст.
 *
 * Цвета подобраны под тёмную тему: сам брендовый цвет (например, #005BFF у
 * Ozon) на чёрном фоне слишком тёмный, поэтому у каждого маркетплейса есть
 * отдельный `text` с достаточным контрастом.
 */
export interface MarketplaceTheme {
  /** Человеческое название: «Ozon», «Wildberries», … */
  label: string
  /** Цвет точки-индикатора и акцент рамки. */
  accent: string
  /** Цвет текста бейджа (контраст на тёмном фоне ≥ 4,5:1). */
  text: string
  /** Фон облачка — полупрозрачный, чтобы не перебивать карточки. */
  background: string
  /** Рамка облачка. */
  border: string
}

const THEMES: Record<Marketplace, MarketplaceTheme> = {
  wb: {
    label: MARKETPLACE_LABELS.wb,
    accent: '#CB11AB',
    text: '#EFA3DE',
    background: 'rgba(203, 17, 171, 0.10)',
    border: 'rgba(203, 17, 171, 0.32)',
  },
  ozon: {
    label: MARKETPLACE_LABELS.ozon,
    accent: '#4C8DFF',
    text: '#8FB6FF',
    background: 'rgba(0, 91, 255, 0.10)',
    border: 'rgba(0, 91, 255, 0.32)',
  },
  yandex: {
    label: MARKETPLACE_LABELS.yandex,
    accent: '#FFD43B',
    text: '#FFE066',
    background: 'rgba(255, 204, 0, 0.08)',
    border: 'rgba(255, 204, 0, 0.28)',
  },
  kaspi: {
    label: MARKETPLACE_LABELS.kaspi,
    accent: '#F14635',
    text: '#FF8A7A',
    background: 'rgba(241, 70, 53, 0.10)',
    border: 'rgba(241, 70, 53, 0.32)',
  },
}

/** Товар без известного маркетплейса — отдельное облачко, а не потеря. */
export const UNKNOWN_MARKETPLACE_THEME: MarketplaceTheme = {
  label: 'Другой магазин',
  accent: 'rgba(255, 255, 255, 0.45)',
  text: 'rgba(255, 255, 255, 0.65)',
  background: 'rgba(255, 255, 255, 0.06)',
  border: 'rgba(255, 255, 255, 0.14)',
}

/** Тема по коду маркетплейса; неизвестный — общая тема «Другой магазин». */
export function marketplaceTheme(
  marketplace: Marketplace | string | null | undefined
): MarketplaceTheme {
  if (!isKnownMarketplace(marketplace ?? null)) return UNKNOWN_MARKETPLACE_THEME
  return THEMES[marketplace as Marketplace]
}

/** Все темы — для тестов и витрины стилей. */
export const MARKETPLACE_THEMES = THEMES
