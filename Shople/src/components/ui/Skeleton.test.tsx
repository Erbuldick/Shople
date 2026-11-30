import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  FeedSkeleton,
  RowListSkeleton,
  Skeleton,
  VideoGridSkeleton,
  VideoPageSkeleton,
} from './Skeleton'

describe('Skeleton', () => {
  it('декоративен для скринридера', () => {
    const { container } = render(<Skeleton className="h-4 w-10" />)
    const block = container.firstElementChild as HTMLElement

    expect(block.getAttribute('aria-hidden')).toBe('true')
    expect(block.className).toContain('animate-pulse')
    expect(block.className).toContain('h-4')
  })
})

describe('скелетоны страниц', () => {
  it('лента сообщает о загрузке и держит место под рамку', () => {
    render(<FeedSkeleton />)

    const status = screen.getByTestId('feed-skeleton')
    expect(status.getAttribute('role')).toBe('status')
    expect(status.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Загрузка ленты…')).toBeInTheDocument()
  })

  it('сетка видео рисует запрошенное число карточек', () => {
    const { container } = render(<VideoGridSkeleton count={6} />)

    expect(screen.getByTestId('video-grid-skeleton').getAttribute('aria-busy')).toBe('true')
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(6)
  })

  it('страница видео сообщает о загрузке', () => {
    render(<VideoPageSkeleton />)
    expect(screen.getByText('Загрузка видео…')).toBeInTheDocument()
  })

  it('список строк сообщает о загрузке', () => {
    render(<RowListSkeleton rows={2} label="Загрузка настроек…" />)
    expect(screen.getByText('Загрузка настроек…')).toBeInTheDocument()
  })
})
