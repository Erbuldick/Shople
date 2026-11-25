import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SocialActions from './SocialActions'

describe('SocialActions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('рендерит переданные счётчики', () => {
    render(
      <SocialActions videoId="v1" likeCount={42} saveCount={7} commentCount={3} />
    )
    expect(screen.getByLabelText('Нравится')).toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('показывает прочерк при нулевом счётчике', () => {
    render(<SocialActions videoId="v1" likeCount={0} />)
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
  })

  it('клик по лайку вызывает onLike с videoId и новым состоянием', () => {
    const onLike = vi.fn()
    render(<SocialActions videoId="v1" likeCount={0} onLike={onLike} />)

    fireEvent.click(screen.getByLabelText('Нравится'))

    expect(onLike).toHaveBeenCalledTimes(1)
    expect(onLike).toHaveBeenCalledWith('v1', true)
  })

  it('оптимистично увеличивает счётчик лайков', () => {
    render(<SocialActions videoId="v1" likeCount={10} />)

    fireEvent.click(screen.getByLabelText('Нравится'))

    expect(screen.getByText('11')).toBeInTheDocument()
  })

  it('защищает от двойного клика (debounce)', () => {
    const onLike = vi.fn()
    render(<SocialActions videoId="v1" onLike={onLike} />)

    const btn = screen.getByLabelText('Нравится')
    fireEvent.click(btn)
    fireEvent.click(btn)
    fireEvent.click(btn)

    // Первый клик проходит, остальные блокируются до сброса таймера
    expect(onLike).toHaveBeenCalledTimes(1)
  })

  it('вызывает onSave при клике на закладку', () => {
    const onSave = vi.fn()
    render(<SocialActions videoId="v1" onSave={onSave} />)

    fireEvent.click(screen.getByLabelText('Сохранить'))

    expect(onSave).toHaveBeenCalledWith('v1', true)
  })

  it('вызывает onShare при клике на шеринг', () => {
    const onShare = vi.fn()
    render(<SocialActions videoId="v1" onShare={onShare} />)

    fireEvent.click(screen.getByLabelText('Поделиться'))

    expect(onShare).toHaveBeenCalledWith('v1')
  })

  it('уважает начальное состояние isLiked', () => {
    const onLike = vi.fn()
    render(<SocialActions videoId="v1" isLiked={true} onLike={onLike} />)

    fireEvent.click(screen.getByLabelText('Нравится'))

    // Был лайкнут → клик снимает лайк
    expect(onLike).toHaveBeenCalledWith('v1', false)
  })
})
