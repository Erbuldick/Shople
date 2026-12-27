import { describe, it, expect, vi } from 'vitest'
import {
  capturePoster,
  computePosterCrop,
  isAllowedPosterSize,
  isAllowedPosterType,
  posterFileName,
  POSTER_ASPECT,
} from './poster'
import { MAX_POSTER_SIZE_BYTES, POSTER_WIDTH } from './constants'

describe('computePosterCrop', () => {
  it('вертикальное 9:16 берёт целиком', () => {
    const crop = computePosterCrop(1080, 1920)

    expect(crop).not.toBeNull()
    expect(crop!.sx).toBe(0)
    expect(crop!.sy).toBe(0)
    expect(crop!.width).toBe(POSTER_WIDTH)
    expect(crop!.height).toBe(Math.round(POSTER_WIDTH / POSTER_ASPECT))
  })

  it('горизонтальное видео обрезает по бокам', () => {
    const crop = computePosterCrop(1920, 1080)!

    // Из 1920 остаётся только 607 px по центру
    expect(crop.sw).toBe(Math.round(1080 * POSTER_ASPECT))
    expect(crop.sx).toBe(Math.round((1920 - crop.sw) / 2))
    expect(crop.sy).toBe(0)
    expect(crop.sx + crop.sw).toBeLessThanOrEqual(1920)
  })

  it('квадрат обрезает по бокам симметрично', () => {
    const crop = computePosterCrop(1000, 1000)!

    expect(crop.sw).toBe(Math.round(1000 * POSTER_ASPECT))
    expect(crop.sx).toBe(Math.round((1000 - crop.sw) / 2))
    expect(crop.sy).toBe(0)
  })

  it('меньший кадр не растягивает', () => {
    const crop = computePosterCrop(270, 480)!
    expect(crop.width).toBe(270)
  })

  it('мусорные размеры → null', () => {
    expect(computePosterCrop(0, 0)).toBeNull()
    expect(computePosterCrop(-10, 100)).toBeNull()
    expect(computePosterCrop(Number.NaN, 100)).toBeNull()
  })

  it('пропорция результата всегда 9:16', () => {
    for (const [w, h] of [
      [1920, 1080],
      [1080, 1920],
      [800, 800],
      [3840, 2160],
    ]) {
      const crop = computePosterCrop(w, h)!
      expect(crop.width / crop.height).toBeCloseTo(POSTER_ASPECT, 1)
    }
  })
})

describe('проверки обложки', () => {
  it('пропускает jpeg, png и webp', () => {
    expect(isAllowedPosterType('image/jpeg')).toBe(true)
    expect(isAllowedPosterType('image/png')).toBe(true)
    expect(isAllowedPosterType('image/webp')).toBe(true)
  })

  it('не пропускает видео, svg и пустой тип', () => {
    expect(isAllowedPosterType('video/mp4')).toBe(false)
    expect(isAllowedPosterType('image/svg+xml')).toBe(false)
    expect(isAllowedPosterType('')).toBe(false)
    expect(isAllowedPosterType(null)).toBe(false)
  })

  it('лимит размера', () => {
    expect(isAllowedPosterSize(1024)).toBe(true)
    expect(isAllowedPosterSize(MAX_POSTER_SIZE_BYTES)).toBe(true)
    expect(isAllowedPosterSize(MAX_POSTER_SIZE_BYTES + 1)).toBe(false)
    expect(isAllowedPosterSize(0)).toBe(false)
    expect(isAllowedPosterSize(Number.NaN)).toBe(false)
  })

  it('имя файла обложки', () => {
    expect(posterFileName(1234)).toBe('poster-1234.jpg')
    expect(posterFileName()).toMatch(/^poster-\d+\.jpg$/)
  })
})

/** Минимальная замена <video>: события и размеры, без декодирования. */
class FakeVideo extends EventTarget {
  duration = 10
  videoWidth = 1080
  videoHeight = 1920
  muted = false
  playsInline = false
  crossOrigin = ''
  preload = ''
  private _currentTime = 0
  private _src = ''

  get currentTime() {
    return this._currentTime
  }

  set currentTime(value: number) {
    this._currentTime = value
    queueMicrotask(() => this.dispatchEvent(new Event('seeked')))
  }

  get src() {
    return this._src
  }

  set src(value: string) {
    this._src = value
    queueMicrotask(() => this.dispatchEvent(new Event('loadeddata')))
  }

  removeAttribute() {}
  load() {}
}

function makeEnv(overrides: Record<string, unknown> = {}) {
  let video = new FakeVideo()
  const drawImage = vi.fn()
  const toBlob = vi.fn((cb: (blob: Blob | null) => void) =>
    cb(new Blob([new Uint8Array(2048)], { type: 'image/jpeg' }))
  )

  const env = {
    createVideo: () => video as unknown as HTMLVideoElement,
    createCanvas: (width: number, height: number) =>
      ({ width, height, getContext: () => ({ drawImage }), toBlob }) as unknown as HTMLCanvasElement,
    createObjectURL: () => 'blob:fake',
    revokeObjectURL: vi.fn(),
    timeoutMs: 50,
    ...overrides,
  }

  return { env, drawImage, toBlob, getVideo: () => video }
}

describe('capturePoster', () => {
  it('снимает кадр, ждёт seeked и отдаёт JPEG', async () => {
    const { env, drawImage } = makeEnv()
    const blob = await capturePoster(new Blob(['video']), env)

    expect(blob).not.toBeNull()
    expect(blob!.type).toBe('image/jpeg')
    expect(drawImage).toHaveBeenCalledTimes(1)
    // Источник кадрируется по 9:16, а не тянется на весь кадр
    const args = drawImage.mock.calls[0]
    expect(args[3]).toBe(Math.round(1920 * POSTER_ASPECT))
  })

  it('освобождает object URL в любом случае', async () => {
    const revokeObjectURL = vi.fn()
    const { env } = makeEnv({ revokeObjectURL })

    await capturePoster(new Blob(['video']), env)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake')
  })

  it('ошибка декодирования → null, без исключения', async () => {
    const { env, getVideo } = makeEnv()
    const originalCreate = env.createVideo
    env.createVideo = () => {
      const video = getVideo()
      queueMicrotask(() => video.dispatchEvent(new Event('error')))
      return originalCreate()
    }

    await expect(capturePoster(new Blob(['broken']), env)).resolves.toBeNull()
  })

  it('нулевые размеры кадра → null', async () => {
    const { env, getVideo } = makeEnv()
    const originalCreate = env.createVideo
    env.createVideo = () => {
      const video = getVideo()
      video.videoWidth = 0
      video.videoHeight = 0
      return originalCreate()
    }

    await expect(capturePoster(new Blob(['video']), env)).resolves.toBeNull()
  })

  it('canvas без toBlob → null', async () => {
    const { env } = makeEnv({
      createCanvas: () => ({ getContext: () => ({ drawImage: vi.fn() }) }) as unknown as HTMLCanvasElement,
    })

    await expect(capturePoster(new Blob(['video']), env)).resolves.toBeNull()
  })

  it('слишком большая обложка отбрасывается', async () => {
    const { env } = makeEnv({
      createCanvas: (width: number, height: number) =>
        ({
          width,
          height,
          getContext: () => ({ drawImage: vi.fn() }),
          toBlob: (cb: (blob: Blob | null) => void) =>
            cb(new Blob([new Uint8Array(MAX_POSTER_SIZE_BYTES + 1)], { type: 'image/jpeg' })),
        }) as unknown as HTMLCanvasElement,
    })

    await expect(capturePoster(new Blob(['video']), env)).resolves.toBeNull()
  })

  it('сбой createObjectURL не ломает загрузку', async () => {
    const { env } = makeEnv({
      createObjectURL: () => {
        throw new Error('no blob support')
      },
    })

    await expect(capturePoster(new Blob(['video']), env)).resolves.toBeNull()
  })
})
