import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import InfoPanel from './InfoPanel'

const mocks = vi.hoisted(() => ({
  fetchComments: vi.fn(),
  postComment: vi.fn(),
  deleteComment: vi.fn(),
  getUserProfile: vi.fn(),
  trackEvent: vi.fn(),
}))

vi.mock('@/lib/api/comments', () => ({
  fetchComments: mocks.fetchComments,
  postComment: mocks.postComment,
  deleteComment: mocks.deleteComment,
  getUserProfile: mocks.getUserProfile,
}))

vi.mock('@/lib/analytics', () => ({ trackEvent: mocks.trackEvent }))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
  }),
}))

vi.mock('@/components/social/FollowButton', () => ({
  default: () => <button data-testid="follow-button">Подписаться</button>,
}))

const baseProps = {
  videoId: 'v1',
  authorId: 'author-1',
  authorName: 'Аня',
  authorUsername: 'anya',
  authorAvatar: null,
  products: [
    {
      id: 'p1',
      title: 'Кроссовки',
      price: '2 990 ₽',
      imageUrl: '',
      deeplink: 'https://ozon.ru/product/1',
      marketplace: 'ozon' as const,
      productId: '1',
    },
  ],
  commentCount: 0,
  activeTab: 'products' as const,
  onTabChange: vi.fn(),
}

describe('InfoPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.fetchComments.mockResolvedValue([])
    mocks.getUserProfile.mockResolvedValue({ id: 'u1' })
    mocks.postComment.mockResolvedValue({ id: 'c1', text: 'привет', user_id: 'u1' })
    mocks.deleteComment.mockResolvedValue(true)
  })

  it('показывает автора и кнопку подписки', () => {
    render(<InfoPanel {...baseProps} />)

    expect(screen.getByText('Аня')).toBeInTheDocument()
    expect(screen.getByText('@anya')).toBeInTheDocument()
    expect(screen.getByTestId('follow-button')).toBeInTheDocument()
  })

  it('группирует товары по маркетплейсам в облачка', () => {
    render(
      <InfoPanel
        {...baseProps}
        products={[
          { ...baseProps.products[0], id: 'p1', marketplace: 'ozon', title: 'Кроссовки Ozon' },
          { ...baseProps.products[0], id: 'p2', marketplace: 'ozon', title: 'Куртка Ozon' },
          {
            ...baseProps.products[0],
            id: 'p3',
            marketplace: 'wb',
            title: 'Шапка WB',
            deeplink: 'https://wildberries.ru/catalog/3/detail.aspx',
          },
        ]}
      />
    )

    const clouds = screen.getAllByTestId('marketplace-cloud')
    expect(clouds).toHaveLength(2)
    expect(clouds[0].textContent).toContain('Ozon')
    expect(clouds[0].textContent).toContain('2')
    expect(clouds[1].textContent).toContain('Wildberries')
    expect(screen.getByText('Шапка WB')).toBeInTheDocument()
  })

  it('один товар — всё равно одно облачко, без общей подписи «в видео»', () => {
    render(<InfoPanel {...baseProps} />)

    const clouds = screen.getAllByTestId('marketplace-cloud')
    expect(clouds).toHaveLength(1)
    expect(clouds[0].getAttribute('data-marketplace')).toBe('ozon')
    expect(screen.queryByText(/в видео/i)).toBeNull()
  })

  it('товар без маркетплейса попадает в «Другой магазин»', () => {
    render(
      <InfoPanel
        {...baseProps}
        products={[{ ...baseProps.products[0], marketplace: null }]}
      />
    )

    const cloud = screen.getByTestId('marketplace-cloud')
    expect(cloud.textContent).toContain('Другой магазин')
    expect(cloud.getAttribute('data-marketplace')).toBe('unknown')
  })

  it('панель товаров тянется до низа и скроллится внутри', () => {
    render(<InfoPanel {...baseProps} />)

    const panel = screen.getByTestId('info-panel')
    // Корень — колонка на всю высоту, без собственного скролла
    expect(panel.className).toContain('h-full')
    expect(panel.className).toContain('flex-col')
    expect(panel.className).not.toContain('overflow-y-auto')

    // Карточка «Товары/Комментарии» забирает остаток высоты
    const tabCard = panel.querySelectorAll(':scope > div')[1] as HTMLElement
    expect(tabCard.className).toContain('flex-1')
    expect(tabCard.className).toContain('min-h-0')

    // Скролл — внутри списка, с видимым тонким ползунком и без жёсткого max-h
    const scroller = panel.querySelector('[data-panel-scroll]') as HTMLElement
    expect(scroller.className).toContain('overflow-y-auto')
    expect(scroller.className).toContain('scroll-thin')
    expect(scroller.className).not.toContain('scrollbar-hide')
    expect(scroller.className).not.toMatch(/max-h-/)

    // Подсказка о комментариях — внутри карточки, иначе под ней остаётся
    // полоска пустоты и панель кажется короче экрана
    expect(panel.children).toHaveLength(2)
  })

  it('подсказка о комментариях лежит внутри карточки вкладок', () => {
    render(<InfoPanel {...baseProps} commentCount={2} />)

    const panel = screen.getByTestId('info-panel')
    const tabCard = panel.querySelectorAll(':scope > div')[1] as HTMLElement

    expect(panel.children).toHaveLength(2)
    expect(tabCard.textContent).toContain('открой вкладку')
  })

  it('рендерит внешний аватар напрямую, без next/image', () => {
    const avatar = 'https://lh3.googleusercontent.com/a/avatar-test'
    const { container } = render(<InfoPanel {...baseProps} authorAvatar={avatar} />)

    const img = container.querySelector('img')
    expect(img).not.toBeNull()
    expect(img?.getAttribute('src')).toBe(avatar)
    // next/image не умеет произвольные домены и роняет панель.
    expect(img?.getAttribute('srcset')).toBeNull()
  })

  it('рендерит внешние аватары комментаторов напрямую', async () => {
    const avatar = 'https://avatars.mds.yandex.net/get-avatar/test'
    mocks.fetchComments.mockResolvedValue([
      {
        id: 'c1',
        text: 'комментарий',
        user_id: 'u2',
        profiles: { display_name: 'Боря', avatar_url: avatar },
      },
    ])

    const { container } = render(<InfoPanel {...baseProps} activeTab="comments" />)

    await waitFor(() => expect(screen.getByText('комментарий')).toBeInTheDocument())

    const img = container.querySelector('img')
    expect(img?.getAttribute('src')).toBe(avatar)
    expect(img?.getAttribute('srcset')).toBeNull()
  })

  it('показывает товары на вкладке «Товары»', () => {
    render(<InfoPanel {...baseProps} />)

    expect(screen.getByText('Кроссовки')).toBeInTheDocument()
  })

  it('показывает заглушку, когда товаров нет', () => {
    render(<InfoPanel {...baseProps} products={[]} activeTab="products" />)

    expect(screen.getByText('Товаров пока нет')).toBeInTheDocument()
  })

  it('переключает вкладку через onTabChange', () => {
    const onTabChange = vi.fn()
    render(<InfoPanel {...baseProps} onTabChange={onTabChange} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Комментарии' }))

    expect(onTabChange).toHaveBeenCalledWith('comments')
  })

  it('объединяет вкладки в tablist и связывает с панелью', () => {
    render(<InfoPanel {...baseProps} />)

    expect(screen.getByRole('tablist', { name: 'Товары и комментарии' })).toBeInTheDocument()

    const products = screen.getByRole('tab', { name: 'Товары' })
    const comments = screen.getByRole('tab', { name: 'Комментарии' })
    const panel = screen.getByRole('tabpanel')

    expect(products).toHaveAttribute('aria-controls', 'info-tab-panel')
    expect(products).toHaveAttribute('aria-selected', 'true')
    expect(panel).toHaveAttribute('id', 'info-tab-panel')
    expect(panel).toHaveAttribute('aria-labelledby', 'tab-products')

    // Фокус табом попадает только в активную вкладку
    expect(products).toHaveAttribute('tabindex', '0')
    expect(comments).toHaveAttribute('tabindex', '-1')
  })

  it('переключает вкладки стрелками', () => {
    const onTabChange = vi.fn()
    render(<InfoPanel {...baseProps} onTabChange={onTabChange} />)

    const products = screen.getByRole('tab', { name: 'Товары' })
    products.focus()

    fireEvent.keyDown(products, { key: 'ArrowRight' })
    expect(onTabChange).toHaveBeenCalledWith('comments')

    // Обратное направление и края
    fireEvent.keyDown(products, { key: 'ArrowLeft' })
    expect(onTabChange).toHaveBeenLastCalledWith('comments')

    fireEvent.keyDown(products, { key: 'Home' })
    expect(onTabChange).toHaveBeenLastCalledWith('products')

    fireEvent.keyDown(products, { key: 'End' })
    expect(onTabChange).toHaveBeenLastCalledWith('comments')
  })

  it('не перехватывает обычные клавиши', () => {
    const onTabChange = vi.fn()
    render(<InfoPanel {...baseProps} onTabChange={onTabChange} />)

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Товары' }), { key: 'Enter' })
    expect(onTabChange).not.toHaveBeenCalled()
  })

  it('загружает комментарии при открытии вкладки и сообщает счётчик', async () => {
    mocks.fetchComments.mockResolvedValue([
      { id: 'c1', text: 'первый', user_id: 'u2', profiles: { display_name: 'Боря' } },
      { id: 'c2', text: 'второй', user_id: 'u3', profiles: { display_name: 'Вера' } },
    ])
    const onCommentCountChange = vi.fn()

    render(
      <InfoPanel
        {...baseProps}
        activeTab="comments"
        onCommentCountChange={onCommentCountChange}
      />
    )

    await waitFor(() => expect(screen.getByText('первый')).toBeInTheDocument())
    expect(screen.getByText('второй')).toBeInTheDocument()
    expect(onCommentCountChange).toHaveBeenCalledWith(2)
  })

  it('показывает «Комментариев пока нет» для пустого списка', async () => {
    render(<InfoPanel {...baseProps} activeTab="comments" />)

    await waitFor(() => expect(screen.getByText('Комментариев пока нет')).toBeInTheDocument())
  })

  it('показывает ошибку и даёт повторить загрузку', async () => {
    mocks.fetchComments.mockRejectedValueOnce(new Error('timeout'))
    render(<InfoPanel {...baseProps} activeTab="comments" />)

    await waitFor(() => expect(screen.getByText('Не удалось загрузить комментарии')).toBeInTheDocument())

    mocks.fetchComments.mockResolvedValueOnce([
      { id: 'c1', text: 'после повтора', user_id: 'u2', profiles: { display_name: 'Боря' } },
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))

    await waitFor(() => expect(screen.getByText('после повтора')).toBeInTheDocument())
  })

  it('показывает «Загрузка…», пока ответ ещё не пришёл', async () => {
    let resolveComments: (value: unknown) => void = () => {}
    mocks.fetchComments.mockImplementationOnce(
      () => new Promise((resolve) => { resolveComments = resolve })
    )

    render(<InfoPanel {...baseProps} activeTab="comments" />)

    await waitFor(() => expect(mocks.fetchComments).toHaveBeenCalled())
    // Не должно быть кадра с «Комментариев пока нет» до ответа
    expect(screen.getByText('Загрузка…')).toBeInTheDocument()
    expect(screen.queryByText('Комментариев пока нет')).not.toBeInTheDocument()

    await act(async () => {
      resolveComments([])
    })

    await waitFor(() => expect(screen.getByText('Комментариев пока нет')).toBeInTheDocument())
  })

  it('отправляет комментарий и очищает поле', async () => {
    render(<InfoPanel {...baseProps} activeTab="comments" />)

    const input = screen.getByPlaceholderText('Написать комментарий...')
    fireEvent.change(input, { target: { value: 'новый' } })

    await waitFor(() => expect(mocks.fetchComments).toHaveBeenCalled())

    fireEvent.click(screen.getByLabelText('Отправить комментарий'))

    await waitFor(() => expect(mocks.postComment).toHaveBeenCalledWith('v1', 'новый'))
    await waitFor(() => expect(screen.getByText('привет')).toBeInTheDocument())
    expect((input as HTMLInputElement).value).toBe('')
  })

  it('не отправляет пустой комментарий', async () => {
    render(<InfoPanel {...baseProps} activeTab="comments" />)
    await waitFor(() => expect(mocks.fetchComments).toHaveBeenCalled())

    fireEvent.click(screen.getByLabelText('Отправить комментарий'))

    expect(mocks.postComment).not.toHaveBeenCalled()
  })

  it('показывает ошибку, если отправить комментарий не удалось', async () => {
    mocks.postComment.mockResolvedValue(null)
    render(<InfoPanel {...baseProps} activeTab="comments" />)
    await waitFor(() => expect(mocks.fetchComments).toHaveBeenCalled())

    const input = screen.getByPlaceholderText('Написать комментарий...')
    fireEvent.change(input, { target: { value: 'не отправится' } })
    fireEvent.click(screen.getByLabelText('Отправить комментарий'))

    await waitFor(() =>
      expect(screen.getByText(/Не удалось отправить комментарий/)).toBeInTheDocument()
    )
    // Текст не теряем — пользователь может повторить
    expect((input as HTMLInputElement).value).toBe('не отправится')
  })

  it('удаляет свой комментарий', async () => {
    mocks.fetchComments.mockResolvedValue([
      { id: 'c1', text: 'мой', user_id: 'u1', profiles: { display_name: 'Я' } },
    ])
    const onCommentCountChange = vi.fn()

    render(
      <InfoPanel
        {...baseProps}
        activeTab="comments"
        onCommentCountChange={onCommentCountChange}
      />
    )

    await waitFor(() => expect(screen.getByText('мой')).toBeInTheDocument())

    fireEvent.click(screen.getByLabelText('Удалить комментарий'))

    await waitFor(() => expect(mocks.deleteComment).toHaveBeenCalledWith('c1'))
    await waitFor(() => expect(screen.queryByText('мой')).not.toBeInTheDocument())
  })

  it('не показывает удаление для чужих комментариев', async () => {
    mocks.fetchComments.mockResolvedValue([
      { id: 'c1', text: 'чужой', user_id: 'u2', profiles: { display_name: 'Боря' } },
    ])

    render(<InfoPanel {...baseProps} activeTab="comments" />)

    await waitFor(() => expect(screen.getByText('чужой')).toBeInTheDocument())
    expect(screen.queryByLabelText('Удалить комментарий')).not.toBeInTheDocument()
  })

  it('при смене видео не перезаписывает состояние старым ответом', async () => {
    let resolveOld: (value: unknown) => void = () => {}
    mocks.fetchComments.mockImplementationOnce(
      () => new Promise((resolve) => { resolveOld = resolve })
    )

    const { rerender } = render(<InfoPanel {...baseProps} activeTab="comments" />)
    await waitFor(() => expect(mocks.fetchComments).toHaveBeenCalledWith('v1'))

    // Переключились на другое видео, пока запрос ещё летел
    mocks.fetchComments.mockResolvedValue([
      { id: 'c2', text: 'новое видео', user_id: 'u2', profiles: { display_name: 'Вера' } },
    ])
    rerender(<InfoPanel {...baseProps} videoId="v2" activeTab="comments" />)

    // Старый ответ приходит позже
    resolveOld([{ id: 'c1', text: 'старое видео', user_id: 'u2', profiles: { display_name: 'Боря' } }])

    await waitFor(() => expect(screen.getByText('новое видео')).toBeInTheDocument())
    expect(screen.queryByText('старое видео')).not.toBeInTheDocument()
  })
})
