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

  it('лента повторяет раскладку сцены, а не центрирует блоки', () => {
    const { container } = render(<FeedSkeleton />)
    const root = container.firstElementChild as HTMLElement

    // Фон как у FeedStage, а не [var(--background)]
    expect(root.className).toContain('bg-black')
    expect(root.className).not.toContain('justify-center')

    // Экран телефона: на мобильном во весь экран, на десктопе рамка 9/16
    const frame = root.querySelector('.animate-pulse') as HTMLElement
    expect(frame.className).toContain('lg:h-[calc(100vh-2rem)]')
    expect(frame.className).toContain('lg:aspect-[9/16]')

    // Панель автора прижата к правому краю и имеет те же ширины
    const panel = root.lastElementChild as HTMLElement
    expect(panel.className).toContain('w-[320px]')
    expect(panel.className).toContain('xl:w-[360px]')
    expect(panel.className).toContain('mr-4')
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
