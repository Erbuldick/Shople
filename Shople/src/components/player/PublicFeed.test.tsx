import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import PublicFeed from './PublicFeed'

describe('PublicFeed', () => {
  it('рендерит пустое состояние при отсутствии видео', () => {
    render(<PublicFeed items={[]} />)

    expect(screen.getByText('Пока здесь нет видео')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Загрузить видео/i })).toBeInTheDocument()
  })

  it('не показывает пустое состояние, когда есть видео', () => {
    render(
      <PublicFeed
        items={[
          {
            id: 'v1',
            hlsUrl: null,
            title: 'Тестовое видео',
            authorName: 'Автор',
          },
        ]}
      />
    )

    expect(screen.queryByText('Пока здесь нет видео')).not.toBeInTheDocument()
  })
})
