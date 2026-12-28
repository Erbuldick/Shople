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

  it('сообщает состояние лайка и сохранения через aria-pressed', () => {
    const { rerender } = render(<SocialActions videoId="v1" isLiked={false} isSaved={false} />)

    expect(screen.getByLabelText('Нравится')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByLabelText('Сохранить')).toHaveAttribute('aria-pressed', 'false')

    rerender(<SocialActions videoId="v1" isLiked isSaved />)

    expect(screen.getByLabelText('Нравится')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Сохранить')).toHaveAttribute('aria-pressed', 'true')
  })

  it('остальные кнопки не объявляются переключателями', () => {
    render(<SocialActions videoId="v1" onComments={vi.fn()} onReport={vi.fn()} />)

    expect(screen.getByLabelText('Комментарии')).not.toHaveAttribute('aria-pressed')
    expect(screen.getByLabelText('Пожаловаться')).not.toHaveAttribute('aria-pressed')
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

  it('не рендерит кнопку жалобы без onReport', () => {
    render(<SocialActions videoId="v1" />)
    expect(screen.queryByLabelText('Пожаловаться')).not.toBeInTheDocument()
  })

  it('рендерит иконку жалобы как три точки', () => {
    render(<SocialActions videoId="v1" onReport={vi.fn()} />)

    const button = screen.getByLabelText('Пожаловаться')
    const circles = button.querySelectorAll('svg circle')

    expect(circles).toHaveLength(3)
    // Точки расположены вертикально и достаточно крупные, чтобы читаться
    const cy = Array.from(circles).map((c) => Number(c.getAttribute('cy')))
    expect(cy).toEqual([5, 12, 19])
    for (const circle of Array.from(circles)) {
      expect(Number(circle.getAttribute('r'))).toBeGreaterThanOrEqual(2)
    }
  })

  it('вызывает onReport при клике на жалобу', () => {
    const onReport = vi.fn()
    render(<SocialActions videoId="v1" onReport={onReport} />)

    fireEvent.click(screen.getByLabelText('Пожаловаться'))

    expect(onReport).toHaveBeenCalledWith('v1')
  })

  it('открывает комментарии через onComments', () => {
    const onComments = vi.fn()
    render(<SocialActions videoId="v1" onComments={onComments} />)

    fireEvent.click(screen.getByLabelText('Комментарии'))

    expect(onComments).toHaveBeenCalledWith('v1')
  })

  it('без onComments кнопка комментариев неактивна', () => {
    render(<SocialActions videoId="v1" />)
    expect(screen.getByLabelText('Комментарии')).toBeDisabled()
  })

  it('подхватывает данные родителя, а не живёт своим состоянием', () => {
    const { rerender } = render(<SocialActions videoId="v1" isLiked={false} likeCount={10} />)

    fireEvent.click(screen.getByLabelText('Нравится'))
    expect(screen.getByText('11')).toBeInTheDocument()

    // Сервер подтвердил лайк — родитель прислал те же значения
    rerender(<SocialActions videoId="v1" isLiked likeCount={11} />)
    expect(screen.getByText('11')).toBeInTheDocument()

    // Ошибка сервера — родитель откатил, кнопка обязана это показать
    rerender(<SocialActions videoId="v1" isLiked={false} likeCount={10} />)
    expect(screen.getByText('10')).toBeInTheDocument()
  })

  it('в режиме plain рисует иконку без кружка', () => {
    render(<SocialActions videoId="v1" plain onComments={vi.fn()} />)

    const like = screen.getByLabelText('Нравится')
    expect(like.querySelector('.rounded-full')).toBeNull()
    expect(like.querySelector('.min-h-11')).not.toBeNull()
  })

  it('показывает кнопку товаров, если передан onProducts', () => {
    const onProducts = vi.fn()
    render(<SocialActions videoId="v1" onProducts={onProducts} productCount={2} />)

    fireEvent.click(screen.getByLabelText('Товары'))
    expect(onProducts).toHaveBeenCalledWith('v1')
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('при смене видео берёт новые счётчики и состояния', () => {
    const { rerender } = render(<SocialActions videoId="v1" isLiked likeCount={5} />)

    rerender(<SocialActions videoId="v2" isLiked={false} likeCount={7} isSaved />)

    expect(screen.getByText('7')).toBeInTheDocument()
  })
})
