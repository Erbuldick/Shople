import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ActionRail from './ActionRail'

const baseProps = {
  videoId: 'v1',
  likeCount: 12,
  commentCount: 3,
  saveCount: 5,
  isLiked: false,
  isSaved: false,
  muted: false,
}

describe('ActionRail', () => {
  it('размещает кнопки тремя группами: звук / соц / низ', () => {
    const { container } = render(<ActionRail {...baseProps} />)

    const top = container.querySelector('[data-testid="rail-top"]')!
    const center = container.querySelector('[data-testid="rail-center"]')!
    const bottom = container.querySelector('[data-testid="rail-bottom"]')!

    expect(top.querySelector('[aria-label="Выключить звук"]')).toBeTruthy()

    expect(center.querySelector('[aria-label="Нравится"]')).toBeTruthy()
    expect(center.querySelector('[aria-label="Комментарии"]')).toBeTruthy()
    expect(center.querySelector('[aria-label="Сохранить"]')).toBeTruthy()
    expect(center.querySelector('[aria-label="Поделиться"]')).toBeTruthy()

    expect(bottom.querySelector('[aria-label="Пожаловаться"]')).toBeTruthy()
    expect(bottom.querySelector('[aria-label="Предыдущее видео"]')).toBeTruthy()
    expect(bottom.querySelector('[aria-label="Следующее видео"]')).toBeTruthy()
  })

  it('не рисует разделительных линий между группами', () => {
    const { container } = render(<ActionRail {...baseProps} />)
    const rail = container.querySelector('[data-testid="action-rail"]')!

    expect(rail.className).not.toMatch(/\bborder\b/)
    expect(rail.innerHTML).not.toMatch(/divide-/)
  })

  it('показывает счётчики и прочерк при нуле', () => {
    render(<ActionRail {...baseProps} likeCount={0} commentCount={0} saveCount={0} />)

    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3)
  })

  it('вызывает onLike с новым состоянием', () => {
    const onLike = vi.fn()
    render(<ActionRail {...baseProps} onLike={onLike} />)

    fireEvent.click(screen.getByLabelText('Нравится'))

    expect(onLike).toHaveBeenCalledWith('v1', true)
  })

  it('снимает лайк, если он уже есть', () => {
    const onLike = vi.fn()
    render(<ActionRail {...baseProps} isLiked onLike={onLike} />)

    fireEvent.click(screen.getByLabelText('Нравится'))

    expect(onLike).toHaveBeenCalledWith('v1', false)
  })

  it('вызывает onSave, onShare, onReport и onComments', () => {
    const onSave = vi.fn()
    const onShare = vi.fn()
    const onReport = vi.fn()
    const onComments = vi.fn()

    render(
      <ActionRail
        {...baseProps}
        onSave={onSave}
        onShare={onShare}
        onReport={onReport}
        onComments={onComments}
      />
    )

    fireEvent.click(screen.getByLabelText('Сохранить'))
    fireEvent.click(screen.getByLabelText('Поделиться'))
    fireEvent.click(screen.getByLabelText('Пожаловаться'))
    fireEvent.click(screen.getByLabelText('Комментарии'))

    expect(onSave).toHaveBeenCalledWith('v1', true)
    expect(onShare).toHaveBeenCalledWith('v1')
    expect(onReport).toHaveBeenCalledWith('v1')
    expect(onComments).toHaveBeenCalled()
  })

  it('переключает звук и отражает состояние', () => {
    const onToggleMute = vi.fn()
    const { rerender } = render(
      <ActionRail {...baseProps} muted={false} onToggleMute={onToggleMute} />
    )

    fireEvent.click(screen.getByLabelText('Выключить звук'))
    expect(onToggleMute).toHaveBeenCalledTimes(1)

    rerender(<ActionRail {...baseProps} muted onToggleMute={onToggleMute} />)
    expect(screen.getByLabelText('Включить звук')).toBeTruthy()
  })

  it('блокирует навигацию, когда листать некуда', () => {
    const onPrev = vi.fn()
    const onNext = vi.fn()
    render(
      <ActionRail {...baseProps} canPrev={false} canNext={false} onPrev={onPrev} onNext={onNext} />
    )

    expect(screen.getByLabelText('Предыдущее видео')).toBeDisabled()
    expect(screen.getByLabelText('Следующее видео')).toBeDisabled()
  })

  it('вызывает навигацию при наличии соседей', () => {
    const onPrev = vi.fn()
    const onNext = vi.fn()
    render(<ActionRail {...baseProps} canPrev canNext onPrev={onPrev} onNext={onNext} />)

    fireEvent.click(screen.getByLabelText('Предыдущее видео'))
    fireEvent.click(screen.getByLabelText('Следующее видео'))

    expect(onPrev).toHaveBeenCalled()
    expect(onNext).toHaveBeenCalled()
  })

  it('сообщает состояние переключателей через aria-pressed', () => {
    const { rerender } = render(<ActionRail {...baseProps} />)

    expect(screen.getByLabelText('Нравится')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByLabelText('Сохранить')).toHaveAttribute('aria-pressed', 'false')

    rerender(<ActionRail {...baseProps} isLiked isSaved />)

    expect(screen.getByLabelText('Нравится')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Сохранить')).toHaveAttribute('aria-pressed', 'true')
  })

  it('обычные кнопки не объявляются переключателями', () => {
    render(<ActionRail {...baseProps} />)

    // aria-pressed есть только у лайка и сохранения
    expect(screen.getByLabelText('Поделиться')).not.toHaveAttribute('aria-pressed')
    expect(screen.getByLabelText('Пожаловаться')).not.toHaveAttribute('aria-pressed')
    expect(screen.getByLabelText('Комментарии')).not.toHaveAttribute('aria-pressed')
  })

  it('озвучивает изменение лайка в живом регионе', () => {
    const { rerender } = render(<ActionRail {...baseProps} />)
    const live = screen.getByTestId('rail-announcement')

    // При монтировании регион молчит
    expect(live).toHaveTextContent('')

    rerender(<ActionRail {...baseProps} isLiked />)
    expect(live).toHaveTextContent('Добавлено в избранное')

    rerender(<ActionRail {...baseProps} isLiked={false} />)
    expect(live).toHaveTextContent('Убрано из избранного')
  })

  it('озвучивает сохранение и звук', () => {
    const { rerender } = render(<ActionRail {...baseProps} />)

    rerender(<ActionRail {...baseProps} isSaved />)
    expect(screen.getByTestId('rail-announcement')).toHaveTextContent('Сохранено')

    rerender(<ActionRail {...baseProps} isSaved muted />)
    expect(screen.getByTestId('rail-announcement')).toHaveTextContent('Звук выключен')
  })

  it('скрывает декоративные иконки и счётчики от скринридера', () => {
    const { container } = render(<ActionRail {...baseProps} />)

    const icons = container.querySelectorAll('button > span[aria-hidden="true"]')
    expect(icons.length).toBeGreaterThan(0)

    // Счётчик дублировал бы цифру из aria-label «Нравится»
    const counters = Array.from(container.querySelectorAll('button > span[aria-hidden="true"]'))
      .filter((node) => node.textContent === '12')
    expect(counters.length).toBeGreaterThan(0)
  })
})
