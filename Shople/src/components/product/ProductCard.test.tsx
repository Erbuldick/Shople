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

  it('не анимирует появление картинки — при листании нет вспышки', () => {
    const { container } = render(
      <ProductCard
        title="Товар"
        price="100 ₽"
        imageUrl="https://cdn.example.com/product.jpg"
        deeplink="#"
      />
    )

    const image = container.querySelector('img')
    expect(image).not.toBeNull()
    // Раньше картинка стартовала с opacity: 0 и пульсирующим скелетоном:
    // при каждом листании карточка «мигала».
    expect(image?.className).not.toContain('opacity-0')
    expect(container.querySelector('.animate-pulse')).toBeNull()
    // Внешние картинки товаров идут напрямую: next/image падал на
    // незнакомых доменах маркетплейсов («Invalid src prop»).
    expect(image?.getAttribute('src')).toBe('https://cdn.example.com/product.jpg')
    expect(image?.getAttribute('srcset')).toBeNull()
  })

  it('показывает метку маркетплейса рядом с ценой', () => {
    render(
      <ProductCard title="Наушники" price="990 ₽" imageUrl="" deeplink="#" marketplace="ozon" />
    )

    expect(screen.getByText('Ozon')).toBeTruthy()
    expect(screen.getByTestId('product-price').textContent).toBe('990 ₽')
  })

  it('не дублирует маркетплейс, если он уже в названии', () => {
    // Фолбэк «Товар Ozon» уже содержит бренд
    render(<ProductCard title="Товар Ozon" price="" imageUrl="" deeplink="#" marketplace="ozon" />)

    expect(screen.queryByText('Ozon')).toBeNull()
  })

  it('неизвестный маркетплейс не показывается меткой', () => {
    render(<ProductCard title="Товар" price="100 ₽" imageUrl="" deeplink="#" marketplace="aliexpress" />)

    expect(screen.queryByText('aliexpress')).toBeNull()
    expect(screen.getByTestId('product-price').textContent).toBe('100 ₽')
  })

  it('партнёрская ссылка Mobzio приоритетнее канонической и без UTM', () => {
    render(
      <ProductCard
        title="Лампа"
        price="100 ₽"
        imageUrl=""
        deeplink="https://www.ozon.ru/product/1/"
        affiliateUrl="https://brand.mobz.site/abc123"
        marketplace="ozon"
        productId="1"
        videoId="video-1"
        showButton
      />
    )

    fireEvent.click(screen.getByLabelText('Купить'))

    expect(openProductUrl).toHaveBeenCalledWith('https://brand.mobz.site/abc123')
  })

  it('без партнёрской ссылки ведёт по канонической', () => {
    render(
      <ProductCard
        title="Лампа"
        price="100 ₽"
        imageUrl=""
        deeplink="https://www.ozon.ru/product/1/"
        affiliateUrl={null}
        marketplace="ozon"
        productId="1"
        showButton
      />
    )

    fireEvent.click(screen.getByLabelText('Купить'))

    expect(openProductUrl).toHaveBeenCalledWith('https://www.ozon.ru/product/1/?utm_source=shople&utm_medium=video')
  })
})
