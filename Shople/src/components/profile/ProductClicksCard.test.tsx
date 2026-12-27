import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ProductClicksCard from './ProductClicksCard'
import type { ProductClicksStats } from '@/lib/api/analytics'

const stats: ProductClicksStats = {
  days: 30,
  total: 12,
  items: [
    {
      productId: 'p1',
      title: 'Фитолампа для рассады',
      marketplace: 'ozon',
      clicks: 8,
      lastClickedAt: '2026-11-30T10:00:00Z',
    },
    {
      productId: 'p2',
      title: 'Шапка с завязками',
      marketplace: 'wb',
      clicks: 4,
      lastClickedAt: null,
    },
  ],
}

describe('ProductClicksCard', () => {
  it('показывает период, сумму и строки товаров', () => {
    render(<ProductClicksCard stats={stats} />)

    expect(screen.getByText('Переходы в магазины')).toBeInTheDocument()
    expect(screen.getByText('за 30 дней')).toBeInTheDocument()
    expect(screen.getByText(/12 переходов по товарам/)).toBeInTheDocument()

    const rows = screen.getAllByTestId('product-clicks-row')
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toContain('Фитолампа для рассады')
    expect(rows[0].textContent).toContain('Ozon')
    expect(rows[0].textContent).toContain('8')
    expect(rows[1].textContent).toContain('Wildberries')
  })

  it('склоняет слово для одного перехода', () => {
    render(<ProductClicksCard stats={{ ...stats, total: 1 }} />)
    expect(screen.getByText(/1 переход по товарам/)).toBeInTheDocument()
  })

  it('без переходов объясняет, откуда они возьмутся', () => {
    render(<ProductClicksCard stats={{ days: 30, total: 0, items: [] }} />)

    expect(screen.getByText(/Пока ни одного перехода/)).toBeInTheDocument()
    expect(screen.queryAllByTestId('product-clicks-row')).toHaveLength(0)
  })

  it('обрезает список до лимита и предлагает посмотреть остальное', () => {
    const many = {
      ...stats,
      total: 30,
      items: Array.from({ length: 7 }, (_, index) => ({
        ...stats.items[0],
        productId: `p${index}`,
        clicks: 10 - index,
      })),
    }

    render(<ProductClicksCard stats={many} limit={5} />)

    expect(screen.getAllByTestId('product-clicks-row')).toHaveLength(5)
    expect(screen.getByText(/Ещё 2 товар/)).toBeInTheDocument()
  })

  it('при ошибке загрузки показывает мягкое сообщение, а не пустоту', () => {
    render(<ProductClicksCard stats={null} />)

    expect(screen.getByTestId('product-clicks').textContent).toMatch(/Не удалось загрузить/)
  })

  it('дата последнего перехода выводится, если она есть', () => {
    render(<ProductClicksCard stats={stats} />)

    const rows = screen.getAllByTestId('product-clicks-row')
    expect(rows[0].textContent).toMatch(/последний/)
    expect(rows[1].textContent).not.toMatch(/последний/)
  })
})
