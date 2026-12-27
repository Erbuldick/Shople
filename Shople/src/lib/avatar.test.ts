import { describe, it, expect, vi } from 'vitest'
import {
  avatarFileName,
  computeSquareCrop,
  isAllowedAvatarSize,
  isAllowedAvatarType,
  resizeAvatar,
} from './avatar'
import { AVATAR_OUTPUT_SIZE, MAX_AVATAR_SIZE_BYTES } from './constants'

describe('computeSquareCrop', () => {
  it('квадратное фото берёт целиком', () => {
    expect(computeSquareCrop(800, 800)).toEqual({ sx: 0, sy: 0, size: 800 })
  })

  it('горизонтальное режет по бокам симметрично', () => {
    expect(computeSquareCrop(1200, 800)).toEqual({ sx: 200, sy: 0, size: 800 })
  })

  it('вертикальное режет сверху и снизу', () => {
    expect(computeSquareCrop(800, 1200)).toEqual({ sx: 0, sy: 200, size: 800 })
  })

  it('мусорные размеры → null', () => {
    expect(computeSquareCrop(0, 100)).toBeNull()
    expect(computeSquareCrop(100, -1)).toBeNull()
    expect(computeSquareCrop(Number.NaN, 100)).toBeNull()
  })
})

describe('проверки файла', () => {
  it('пропускает jpeg, png и webp', () => {
    expect(isAllowedAvatarType('image/jpeg')).toBe(true)
    expect(isAllowedAvatarType('image/png')).toBe(true)
    expect(isAllowedAvatarType('image/webp')).toBe(true)
  })

  it('не пропускает gif, svg и видео', () => {
    expect(isAllowedAvatarType('image/gif')).toBe(false)
    expect(isAllowedAvatarType('image/svg+xml')).toBe(false)
    expect(isAllowedAvatarType('video/mp4')).toBe(false)
    expect(isAllowedAvatarType(null)).toBe(false)
  })

  it('лимит размера', () => {
    expect(isAllowedAvatarSize(1024)).toBe(true)
    expect(isAllowedAvatarSize(MAX_AVATAR_SIZE_BYTES)).toBe(true)
    expect(isAllowedAvatarSize(MAX_AVATAR_SIZE_BYTES + 1)).toBe(false)
    expect(isAllowedAvatarSize(0)).toBe(false)
  })

  it('имя файла', () => {
    expect(avatarFileName(42)).toBe('avatar-42.jpg')
    expect(avatarFileName()).toMatch(/^avatar-\d+\.jpg$/)
  })
})

describe('resizeAvatar', () => {
  function makeEnv(options: {
    width?: number
    height?: number
    blob?: Blob | null
    loadError?: boolean
  } = {}) {
    const drawImage = vi.fn()
    const revokeObjectURL = vi.fn()

    const env = {
      loadImage: async () => {
        if (options.loadError) throw new Error('decode failed')
        return { width: options.width ?? 1000, height: options.height ?? 600 } as unknown as
          CanvasImageSource & { width: number; height: number }
      },
      createCanvas: (size: number) =>
        ({
          width: size,
          height: size,
          getContext: () => ({ drawImage }),
          toBlob: (cb: (blob: Blob | null) => void) =>
            cb(options.blob === undefined ? new Blob(['x'], { type: 'image/jpeg' }) : options.blob),
        }) as unknown as HTMLCanvasElement,
      createObjectURL: () => 'blob:fake',
      revokeObjectURL,
      timeoutMs: 50,
    }

    return { env, drawImage, revokeObjectURL }
  }

  it('возвращает квадратный JPEG заданного размера', async () => {
    const { env, drawImage } = makeEnv()
    const blob = await resizeAvatar(new Blob(['raw']), env)

    expect(blob).not.toBeNull()
    expect(blob!.type).toBe('image/jpeg')

    // Обрезаем по меньшей стороне и рисуем в 512×512
    const args = drawImage.mock.calls[0]
    expect(args[3]).toBe(600) // sw
    expect(args[4]).toBe(600) // sh
    expect(args[5]).toBe(0)
    expect(args[6]).toBe(0)
    expect(args[7]).toBe(AVATAR_OUTPUT_SIZE)
    expect(args[8]).toBe(AVATAR_OUTPUT_SIZE)
  })

  it('освобождает object URL даже при ошибке', async () => {
    const { env, revokeObjectURL } = makeEnv({ loadError: true })

    await expect(resizeAvatar(new Blob(['raw']), env)).resolves.toBeNull()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake')
  })

  it('null, если файл не декодируется', async () => {
    const { env } = makeEnv({ loadError: true })
    await expect(resizeAvatar(new Blob(['raw']), env)).resolves.toBeNull()
  })

  it('null, если canvas не отдал blob', async () => {
    const { env } = makeEnv({ blob: null })
    await expect(resizeAvatar(new Blob(['raw']), env)).resolves.toBeNull()
  })

  it('null, если результат больше лимита', async () => {
    const oversize = new Blob([new Uint8Array(MAX_AVATAR_SIZE_BYTES + 1)], { type: 'image/jpeg' })
    const { env } = makeEnv({ blob: oversize })

    await expect(resizeAvatar(new Blob(['raw']), env)).resolves.toBeNull()
  })

  it('не падает, если размеры картинки нулевые', async () => {
    const { env } = makeEnv({ width: 0, height: 0 })
    await expect(resizeAvatar(new Blob(['raw']), env)).resolves.toBeNull()
  })
})
