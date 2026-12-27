import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import MarketplaceCloud from './MarketplaceCloud'
import { marketplaceTheme } from '@/lib/marketplace-theme'

function group(marketplace: 'ozon' | 'wb' | 'kaspi' | null, count = 2) {
  return {
    marketplace,
    label: marketplaceTheme(marketplace).label,
    items: Array.from({ length: count }, (_, index) => ({ id: `${marketplace}-${index}` })),
  }
}

describe('MarketplaceCloud', () => {
  it('показывает бейдж с названием и счётчиком', () => {
    render(
      <MarketplaceCloud group={group('ozon', 2)}>
        <p>товар</p>
      </MarketplaceCloud>
    )

    const cloud = screen.getByTestId('marketplace-cloud')
    expect(cloud.textContent).toContain('Ozon')
    expect(cloud.textContent).toContain('2')
    expect(cloud.getAttribute('data-marketplace')).toBe('ozon')
  })

  it('озвучивается скринридером как группа товаров', () => {
    render(
      <MarketplaceCloud group={group('wb', 1)}>
        <p>товар</p>
      </MarketplaceCloud>
    )

    expect(screen.getByRole('group', { name: 'Товары Wildberries, 1 товар' })).toBeTruthy()
  })

  it('рисует содержимое внутри', () => {
    render(
      <MarketplaceCloud group={group('ozon', 1)}>
        <p>Фито-лампа</p>
      </MarketplaceCloud>
    )

    expect(screen.getByText('Фито-лампа')).toBeTruthy()
  })

  it('для неизвестного маркетплейса — «Другой магазин»', () => {
    render(
      <MarketplaceCloud group={group(null, 1)}>
        <p>товар</p>
      </MarketplaceCloud>
    )

    const cloud = screen.getByTestId('marketplace-cloud')
    expect(cloud.textContent).toContain('Другой магазин')
    expect(cloud.getAttribute('data-marketplace')).toBe('unknown')
  })

  it('берёт цвета из темы маркетплейса', () => {
    render(
      <MarketplaceCloud group={group('kaspi', 1)}>
        <p>товар</p>
      </MarketplaceCloud>
    )

    const cloud = screen.getByTestId('marketplace-cloud') as HTMLElement
    expect(cloud.style.borderColor).toBe('rgba(241, 70, 53, 0.32)')
  })
})
