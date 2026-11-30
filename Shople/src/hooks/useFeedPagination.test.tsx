import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { MAX_RETRIES, useFeedPagination } from './useFeedPagination'
import type { FeedItemData } from '@/types'

/** Маленькие задержки, чтобы тесты не ждали реальные секунды. */
const TEST_RETRY_DELAY = 5

function makeItems(count: number, prefix = 'v'): FeedItemData[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${index}`,
    title: `Видео ${index}`,
    hlsUrl: null,
  }))
}

describe('useFeedPagination', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function renderPagination(
    items: FeedItemData[],
    nextOffset: number | null,
    activeIndex = 0,
    options: { maxRetries?: number } = {}
  ) {
    return renderHook(
      ({ index }: { index: number }) =>
        useFeedPagination({
          initialItems: items,
          initialNextOffset: nextOffset,
          sort: 'recent',
          activeIndex: index,
          retryDelayMs: TEST_RETRY_DELAY,
          maxRetries: options.maxRetries ?? MAX_RETRIES,
        }),
      { initialProps: { index: activeIndex } }
    )
  }

  it('не грузит, пока далеко от конца', () => {
    renderPagination(makeItems(10), 10)

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('не грузит, если лента закончилась', () => {
    renderPagination(makeItems(10), null, 9)

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('грузит следующую страницу у конца ленты', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ items: makeItems(2, 'next'), nextOffset: null }),
    })

    const { result } = renderPagination(makeItems(3), 3, 2)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/feed?sort=recent&offset=3'))
    await waitFor(() => expect(result.current.items).toHaveLength(5))
    expect(result.current.nextOffset).toBeNull()
  })

  it('не дублирует уже загруженные видео', async () => {
    const firstPage = makeItems(3)
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ items: firstPage, nextOffset: null }),
    })

    const { result } = renderPagination(firstPage, 3, 2)

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await waitFor(() => expect(result.current.nextOffset).toBeNull())

    expect(result.current.items).toHaveLength(3)
  })

  it('считает пустую страницу концом ленты', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], nextOffset: null }),
    })

    const { result } = renderPagination(makeItems(3), 3, 2)

    await waitFor(() => expect(result.current.nextOffset).toBeNull())
  })

  it('не считает ошибку сервера концом ленты и повторяет запрос', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({}) })
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ items: makeItems(1, 'next'), nextOffset: null }),
    })

    const { result } = renderPagination(makeItems(3), 3, 2)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    // Подгрузка не выключена: offset остаётся, идёт повтор
    expect(result.current.nextOffset).toBe(3)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.items).toHaveLength(4))
    expect(result.current.failed).toBe(false)
  })

  it('перестаёт повторять после maxRetries', async () => {
    fetchMock.mockRejectedValue(new Error('offline'))

    const { result } = renderPagination(makeItems(3), 3, 2, { maxRetries: 2 })

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(result.current.failed).toBe(true)

    // Больше попыток нет
    await new Promise((resolve) => setTimeout(resolve, TEST_RETRY_DELAY * 4))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('догружает при перелистывании к концу', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ items: makeItems(1, 'next'), nextOffset: null }),
    })

    const { rerender } = renderPagination(makeItems(10), 10, 0)
    expect(fetchMock).not.toHaveBeenCalled()

    rerender({ index: 9 })

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/feed?sort=recent&offset=10'))
  })
})
