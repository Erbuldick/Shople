import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { copyToClipboard, shareVideo, videoShareUrl } from './share'

describe('videoShareUrl', () => {
  it('строит ссылку на публичную страницу видео', () => {
    expect(videoShareUrl('v1', 'https://shople.app')).toBe('https://shople.app/video/v1')
  })

  it('использует origin из window, если он не передан', () => {
    expect(videoShareUrl('v2')).toContain('/video/v2')
  })
})

describe('shareVideo', () => {
  const original = navigator

  afterEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(globalThis, 'navigator', { value: original, configurable: true })
  })

  function stubNavigator(value: Record<string, unknown>) {
    Object.defineProperty(globalThis, 'navigator', { value, configurable: true })
  }

  it('использует системный шер-шит, если он есть', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    stubNavigator({ share, clipboard: { writeText: vi.fn() } })

    await expect(shareVideo({ url: 'https://shople.app/video/1', title: 'T' })).resolves.toBe('shared')
    expect(share).toHaveBeenCalledWith({ url: 'https://shople.app/video/1', title: 'T' })
  })

  it('отмена в шер-шите — это cancelled, а не ошибка', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('cancel'), { name: 'AbortError' }))
    stubNavigator({ share })

    await expect(shareVideo({ url: 'https://shople.app/video/1' })).resolves.toBe('cancelled')
  })

  it('без Web Share API копирует ссылку', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubNavigator({ clipboard: { writeText } })

    await expect(shareVideo({ url: 'https://shople.app/video/1' })).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalledWith('https://shople.app/video/1')
  })

  it('недоступный шер-шит с ошибкой всё равно пробует копирование', async () => {
    const share = vi.fn().mockRejectedValue(new Error('NotAllowedError'))
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubNavigator({ share, clipboard: { writeText } })

    await expect(shareVideo({ url: 'https://shople.app/video/1' })).resolves.toBe('copied')
  })

  it('unsupported, если нет ни шер-шита, ни буфера', async () => {
    stubNavigator({})

    await expect(shareVideo({ url: 'https://shople.app/video/1' })).resolves.toBe('unsupported')
  })
})

describe('copyToClipboard', () => {
  const original = navigator

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', { value: original, configurable: true })
  })

  it('возвращает true при успешном копировании', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      configurable: true,
    })

    await expect(copyToClipboard('текст')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('текст')
  })

  it('возвращает false, если буфер недоступен и fallback не сработал', async () => {
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true })
    const execCommand = vi.fn().mockReturnValue(false)
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true })

    await expect(copyToClipboard('текст')).resolves.toBe(false)
  })
})
