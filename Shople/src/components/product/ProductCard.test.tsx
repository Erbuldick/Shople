import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ProductCard from './ProductCard'

const openProductUrl = vi.fn()
vi.mock('@/lib/deeplink', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/deeplink')>()
  return { ...actual, openProductUrl: (...args: unknown[]) => openProductUrl(...args) }
})

beforeEach(() => {
  openProductUrl.mockClear()
})

describe('ProductCard', () => {
  it('показывает название и цену', () => {
    render(<ProductCard title="Наушники" price="2 990 ₽" imageUrl="" deeplink="#" />)

    expect(screen.getByText('Наушники')).toBeTruthy()
    expect(screen.getByText('2 990 ₽')).toBeTruthy()
  })

  it('не рендерит цену, если она пустая', () => {
    const { container } = render(<ProductCard title="Товар" price="" imageUrl="" deeplink="#" />)

    // Остаётся только название, никакого пустого абзаца с ценой
    expect(container.querySelectorAll('p')).toHaveLength(0)
  })

  it('строит ссылку из маркетплейса и id, если deeplink пустой', () => {
    render(
      <ProductCard
        title="Товар"
        price="100 ₽"
        imageUrl=""
        deeplink="#"
        marketplace="wb"
        productId="123"
        showButton
      />
    )

    fireEvent.click(screen.getByLabelText('Купить'))

    expect(openProductUrl).toHaveBeenCalledWith(
      expect.stringContaining('wildberries.ru/catalog/123')
    )
  })

  it('использует ссылку автора, если она задана', () => {
    render(
      <ProductCard
        title="Товар"
        price="100 ₽"
        imageUrl=""
        deeplink="https://www.ozon.ru/product/x-1/"
        showButton
      />
    )

    fireEvent.click(screen.getByLabelText('Купить'))
    expect(openProductUrl).toHaveBeenCalledWith('https://www.ozon.ru/product/x-1/')
  })

  it('блокирует кнопку, если ссылки нет совсем', () => {
    render(<ProductCard title="Товар" price="100 ₽" imageUrl="" showButton />)

    const button = screen.getByLabelText('Ссылка на товар недоступна') as HTMLButtonElement
    expect(button.disabled).toBe(true)

    fireEvent.click(button)
    expect(openProductUrl).not.toHaveBeenCalled()
  })

  it('вызывает onBuy после клика', () => {
    const onBuy = vi.fn()
    render(
      <ProductCard
        title="Товар"
        price="100 ₽"
        imageUrl=""
        deeplink="https://www.ozon.ru/product/x-1/"
        showButton
        onBuy={onBuy}
      />
    )

    fireEvent.click(screen.getByLabelText('Купить'))
    expect(onBuy).toHaveBeenCalledWith('Товар')
  })

  it('показывает заглушку, если картинки нет', () => {
    render(<ProductCard title="Товар" price="100 ₽" imageUrl="" deeplink="#" />)
    expect(screen.getByText('🛍️')).toBeTruthy()
  })
})
