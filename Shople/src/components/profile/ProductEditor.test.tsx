import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ProductEditor from './ProductEditor'

const products = [
  {
    id: 'p1',
    title: 'Фито-лампа',
    price: 2990,
    imageUrl: 'https://cdn.example.com/lamp.jpg',
    displayTitle: 'Фито-лампа',
    marketplaceLabel: 'Ozon',
    productId: '3555659673',
  },
  {
    id: 'p2',
    title: '',
    price: null,
    imageUrl: null,
    displayTitle: 'Товар Ozon',
    marketplaceLabel: 'Ozon',
    productId: '111',
  },
]

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as unknown as Response
}

describe('ProductEditor', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('загружает товары и показывает заполненные поля', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ products }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)

    expect(screen.getByText('Загрузка товаров…')).toBeTruthy()

    await waitFor(() => expect(screen.getByDisplayValue('Фито-лампа')).toBeTruthy())
    expect(screen.getByDisplayValue('2990')).toBeTruthy()
    expect(screen.getByDisplayValue('https://cdn.example.com/lamp.jpg')).toBeTruthy()
  })

  it('пустое название показывает заглушку в placeholder', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ products })))

    render(<ProductEditor videoId="video-1" />)

    await waitFor(() => expect(screen.getByPlaceholderText('Товар Ozon')).toBeTruthy())
  })

  it('сохраняет правку через PATCH и сообщает об успехе', async () => {
    const onChanged = vi.fn()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products }))
      .mockResolvedValueOnce(jsonResponse({ product: {} }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" onChanged={onChanged} />)

    const titleInput = await screen.findByDisplayValue('Фито-лампа')
    fireEvent.change(titleInput, { target: { value: 'Лампа для рассады' } })

    fireEvent.click(screen.getAllByRole('button', { name: 'Сохранить' })[0])

    await waitFor(() => expect(onChanged).toHaveBeenCalled())

    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/api/videos/video-1/products/p1')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({
      title: 'Лампа для рассады',
      price: '2990',
      imageUrl: 'https://cdn.example.com/lamp.jpg',
      affiliateUrl: '',
    })
  })

  it('показывает ошибку сервера и не падает', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products }))
      .mockResolvedValueOnce(jsonResponse({ error: 'Цена должна быть числом' }, false, 400))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)

    await screen.findByDisplayValue('Фито-лампа')
    fireEvent.click(screen.getAllByRole('button', { name: 'Сохранить' })[0])

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Цена должна быть числом')
    )
  })

  it('не отправляет http-ссылку на фото', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)

    const imageInput = await screen.findByDisplayValue('https://cdn.example.com/lamp.jpg')
    fireEvent.change(imageInput, { target: { value: 'http://insecure.example.com/a.jpg' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Сохранить' })[0])

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    // Второго запроса (PATCH) не было
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('убирает товар только после подтверждения', async () => {
    const onChanged = vi.fn()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products }))
      .mockResolvedValueOnce({ ok: true, status: 204, json: async () => ({}) } as unknown as Response)
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" onChanged={onChanged} />)

    await screen.findByDisplayValue('Фито-лампа')

    fireEvent.click(screen.getAllByRole('button', { name: /Убрать товар/ })[0])
    expect(screen.getByText('Убрать?')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Да' }))

    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    // Первый товар исчез из списка
    await waitFor(() => expect(screen.queryByDisplayValue('Фито-лампа')).toBeNull())

    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/api/videos/video-1/products/p1')
    expect(init.method).toBe('DELETE')
  })

  it('пустой список показывает подсказку', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ products: [] })))

    render(<ProductEditor videoId="video-1" />)

    await waitFor(() =>
      expect(screen.getByText(/не привязан ни один товар/i)).toBeTruthy()
    )
  })

  it('сохраняет партнёрскую ссылку Mobzio', async () => {
    const withAffiliate = [{ ...products[0], affiliateUrl: '' }]
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products: withAffiliate }))
      .mockResolvedValueOnce(jsonResponse({ product: {} }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)

    const field = await screen.findByLabelText('Партнёрская ссылка (Mobzio)')
    fireEvent.change(field, { target: { value: 'https://brand.mobz.site/abc123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(JSON.parse(String(init.body)).affiliateUrl).toBe('https://brand.mobz.site/abc123')
  })

  it('не отправляет партнёрскую ссылку с чужого домена', async () => {
    const withAffiliate = [{ ...products[0], affiliateUrl: '' }]
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ products: withAffiliate }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)

    const field = await screen.findByLabelText('Партнёрская ссылка (Mobzio)')
    fireEvent.change(field, { target: { value: 'https://evil.com/x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    expect(screen.getByRole('alert').textContent).toMatch(/mobz\.site/)
    // PATCH не ушёл: только первичный GET
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('добавляет товар к видео и показывает его в списке', async () => {
    const onChanged = vi.fn()
    const created = {
      id: 'p3',
      title: 'Новый товар',
      price: 1500,
      imageUrl: null,
      displayTitle: 'Новый товар',
      marketplaceLabel: 'Ozon',
      productId: '777',
      affiliateUrl: '',
      isTitleFallback: false,
    }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products: [products[0]] }))
      .mockResolvedValueOnce(jsonResponse({ product: created }, true, 201))
      // После добавления редактор перечитывает список с сервера
      .mockResolvedValueOnce(jsonResponse({ products: [products[0], created] }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" onChanged={onChanged} />)

    await screen.findByDisplayValue('Фито-лампа')

    fireEvent.click(screen.getByRole('button', { name: '+ Добавить товар' }))
    const urlField = await screen.findByLabelText('Ссылка на товар')
    fireEvent.change(urlField, {
      target: { value: 'https://www.ozon.ru/product/novyy-tovar-777/' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))

    await waitFor(() => expect(screen.getByDisplayValue('Новый товар')).toBeTruthy())

    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/api/videos/video-1/products')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toMatchObject({
      productUrl: 'https://www.ozon.ru/product/novyy-tovar-777/',
    })
    expect(onChanged).toHaveBeenCalled()
  })

  it('не отправляет добавление со ссылкой не с маркетплейса', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ products: [products[0]] }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)
    await screen.findByDisplayValue('Фито-лампа')

    fireEvent.click(screen.getByRole('button', { name: '+ Добавить товар' }))
    fireEvent.change(await screen.findByLabelText('Ссылка на товар'), {
      target: { value: 'https://evil.example.com/product/1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    expect(screen.getByRole('alert').textContent).toMatch(/Wildberries, Ozon/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('пять товаров маркетплейса не мешают открыть форму и добавить другой', async () => {
    const many = Array.from({ length: 5 }, (_, index) => ({
      ...products[0],
      id: `p${index}`,
      productId: `${index}`,
      marketplace: 'ozon' as const,
    }))
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products: many }))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            product: {
              ...many[0],
              id: 'p9',
              productId: '999',
              marketplace: 'wb',
              marketplaceLabel: 'Wildberries',
            },
          },
          true,
          201
        )
      )
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)
    await screen.findByText(/до 5 на маркетплейс/)

    fireEvent.click(screen.getByRole('button', { name: '+ Добавить товар' }))
    fireEvent.change(await screen.findByLabelText('Ссылка на товар'), {
      target: { value: 'https://www.wildberries.ru/catalog/999/detail.aspx' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  it('шестой товар того же маркетплейса отклоняется на клиенте', async () => {
    const many = Array.from({ length: 5 }, (_, index) => ({
      ...products[0],
      id: `p${index}`,
      productId: `${index}`,
      marketplace: 'ozon' as const,
    }))
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ products: many }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)
    await screen.findByText(/до 5 на маркетплейс/)

    fireEvent.click(screen.getByRole('button', { name: '+ Добавить товар' }))
    fireEvent.change(await screen.findByLabelText('Ссылка на товар'), {
      target: { value: 'https://www.ozon.ru/product/shestoy-777/' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    expect(screen.getByRole('alert').textContent).toMatch(/Ozon уже 5 товаров/)
    // POST не ушёл: только первичный GET
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('стрелка «выше» меняет порядок и отправляет новый список', async () => {
    const list = [
      { ...products[0], id: 'p1', title: 'Первый', displayTitle: 'Первый', marketplace: 'ozon' as const },
      { ...products[0], id: 'p2', title: 'Второй', displayTitle: 'Второй', marketplace: 'ozon' as const },
    ]
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products: list }))
      .mockResolvedValueOnce(jsonResponse({ order: ['p2', 'p1'] }))
      // После перестановки редактор перечитывает список: сервер — источник правды
      .mockResolvedValueOnce(jsonResponse({ products: [list[1], list[0]] }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)
    await waitFor(() => expect(screen.getByLabelText('Выше: Второй')).toBeTruthy())

    fireEvent.click(screen.getByLabelText('Выше: Второй'))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/api/videos/video-1/products/order')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(String(init.body))).toEqual({ order: ['p2', 'p1'] })

    // Порядок пришёл с сервера: «Второй» теперь первый
    const titles = Array.from(
      document.querySelectorAll('input[id^="product-title-"]')
    ).map((el) => (el as HTMLInputElement).value)
    expect(titles[0]).toBe('Второй')
  })

  it('у первого товара группы стрелка «выше» недоступна', async () => {
    const list = [
      { ...products[0], id: 'p1', title: 'Первый', displayTitle: 'Первый', marketplace: 'ozon' as const },
      { ...products[0], id: 'p2', title: 'Второй', displayTitle: 'Второй', marketplace: 'ozon' as const },
    ]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse({ products: list })))

    render(<ProductEditor videoId="video-1" />)
    await waitFor(() => expect(screen.getByLabelText('Выше: Первый')).toBeTruthy())

    expect(screen.getByLabelText('Выше: Первый')).toBeDisabled()
    expect(screen.getByLabelText('Ниже: Второй')).toBeDisabled()
    expect(screen.getByLabelText('Ниже: Первый')).toBeEnabled()
  })

  it('при ошибке перестановки порядок возвращается и показывается сообщение', async () => {
    const list = [
      { ...products[0], id: 'p1', title: 'Первый', displayTitle: 'Первый', marketplace: 'ozon' as const },
      { ...products[0], id: 'p2', title: 'Второй', displayTitle: 'Второй', marketplace: 'ozon' as const },
    ]
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ products: list }))
      .mockResolvedValueOnce(jsonResponse({ error: 'Не удалось изменить порядок' }, false, 500))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)
    await waitFor(() => expect(screen.getByLabelText('Выше: Второй')).toBeTruthy())

    fireEvent.click(screen.getByLabelText('Выше: Второй'))

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    expect(screen.getByRole('alert').textContent).toMatch(/Не удалось изменить порядок/)

    const titles = Array.from(
      document.querySelectorAll('input[id^="product-title-"]')
    ).map((el) => (el as HTMLInputElement).value)
    expect(titles[0]).toBe('Первый')
  })

  it('сбой загрузки показывает «Повторить», повтор перезапрашивает', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, false, 500))
      .mockResolvedValueOnce(jsonResponse({ products }))
    vi.stubGlobal('fetch', fetchMock)

    render(<ProductEditor videoId="video-1" />)

    await waitFor(() => expect(screen.getByText('Повторить')).toBeTruthy())
    fireEvent.click(screen.getByText('Повторить'))

    await waitFor(() => expect(screen.getByDisplayValue('Фито-лампа')).toBeTruthy())
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
