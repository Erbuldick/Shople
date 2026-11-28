import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useFeedSound, FEED_SOUND_STORAGE_KEY } from './useFeedSound'

describe('useFeedSound', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('по умолчанию звук включён', () => {
    const { result } = renderHook(() => useFeedSound())
    expect(result.current.muted).toBe(false)
  })

  it('читает сохранённое значение «выключено»', async () => {
    localStorage.setItem(FEED_SOUND_STORAGE_KEY, '1')
    const { result } = renderHook(() => useFeedSound())

    await act(async () => {})
    expect(result.current.muted).toBe(true)
  })

  it('читает сохранённое значение «включено»', async () => {
    localStorage.setItem(FEED_SOUND_STORAGE_KEY, '0')
    const { result } = renderHook(() => useFeedSound())

    await act(async () => {})
    expect(result.current.muted).toBe(false)
  })

  it('toggleMute переключает и сохраняет выбор', async () => {
    const { result } = renderHook(() => useFeedSound())
    await act(async () => {})

    act(() => result.current.toggleMute())

    expect(result.current.muted).toBe(true)
    expect(localStorage.getItem(FEED_SOUND_STORAGE_KEY)).toBe('1')

    act(() => result.current.toggleMute())

    expect(result.current.muted).toBe(false)
    expect(localStorage.getItem(FEED_SOUND_STORAGE_KEY)).toBe('0')
  })

  it('setMuted с persist=false меняет состояние, но не трогает настройку', async () => {
    const { result } = renderHook(() => useFeedSound())
    await act(async () => {})

    act(() => result.current.setMuted(true, { persist: false }))

    expect(result.current.muted).toBe(true)
    expect(localStorage.getItem(FEED_SOUND_STORAGE_KEY)).toBeNull()
  })

  it('setMuted без опций сохраняет настройку', async () => {
    const { result } = renderHook(() => useFeedSound())
    await act(async () => {})

    act(() => result.current.setMuted(true))

    expect(localStorage.getItem(FEED_SOUND_STORAGE_KEY)).toBe('1')
  })

  it('не падает, если localStorage недоступен', async () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    const { result } = renderHook(() => useFeedSound())
    await act(async () => {})

    expect(() => act(() => result.current.toggleMute())).not.toThrow()
    expect(result.current.muted).toBe(true)

    getItem.mockRestore()
    setItem.mockRestore()
  })
})
