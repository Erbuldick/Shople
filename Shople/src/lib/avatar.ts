/**
 * Аватар профиля: квадрат 512×512 из любого выбранного файла.
 *
 * Ресайз делаем в браузере, а не на сервере: у автора уже есть файл, а нам
 * нужен предсказуемый размер (в навигации 32 px, в профиле 96 px) и малый вес.
 * Сервер всё равно проверяет тип и размер — клиент не источник истины.
 */
import { MAX_AVATAR_SIZE_BYTES, AVATAR_OUTPUT_SIZE, AVATAR_MIME_TYPES } from './constants'

/** Сколько ждём декодирования картинки, прежде чем сдаться. */
export const AVATAR_DECODE_TIMEOUT_MS = 5000

export interface SquareCrop {
  sx: number
  sy: number
  size: number
}

/**
 * Центральный квадрат: берём меньшую сторону.
 * Горизонтальное фото режем по бокам, вертикальное — сверху и снизу.
 */
export function computeSquareCrop(width: number, height: number): SquareCrop | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null
  if (width <= 0 || height <= 0) return null

  const size = Math.min(width, height)

  return {
    sx: Math.round((width - size) / 2),
    sy: Math.round((height - size) / 2),
    size: Math.round(size),
  }
}

export function isAllowedAvatarType(type: string | null | undefined): boolean {
  return !!type && (AVATAR_MIME_TYPES as readonly string[]).includes(type)
}

export function isAllowedAvatarSize(size: number): boolean {
  return Number.isFinite(size) && size > 0 && size <= MAX_AVATAR_SIZE_BYTES
}

/** Имя файла: одинаковое у клиента и сервера. */
export function avatarFileName(stamp: number = Date.now()): string {
  return `avatar-${stamp}.jpg`
}

export interface AvatarResizeEnv {
  loadImage: (url: string) => Promise<{ width: number; height: number } & CanvasImageSource>
  createCanvas: (size: number) => HTMLCanvasElement
  createObjectURL: (blob: Blob) => string
  revokeObjectURL: (url: string) => void
  timeoutMs: number
}

function defaultEnv(): AvatarResizeEnv {
  return {
    loadImage: (url) =>
      new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error('image decode failed'))
        image.src = url
      }),
    createCanvas: (size) => {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      return canvas
    },
    createObjectURL: (blob) => URL.createObjectURL(blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    timeoutMs: AVATAR_DECODE_TIMEOUT_MS,
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

/**
 * Готовит квадратный JPEG для загрузки.
 * `null` — файл не картинка, не декодируется или результат слишком большой.
 */
export async function resizeAvatar(
  file: Blob,
  env: Partial<AvatarResizeEnv> = {}
): Promise<Blob | null> {
  const config: AvatarResizeEnv = { ...defaultEnv(), ...env }
  let objectUrl: string | null = null

  try {
    objectUrl = config.createObjectURL(file)
    const image = await withTimeout(config.loadImage(objectUrl), config.timeoutMs)

    const crop = computeSquareCrop(image.width, image.height)
    if (!crop) return null

    const canvas = config.createCanvas(AVATAR_OUTPUT_SIZE)
    const context = canvas.getContext('2d')
    if (!context) return null

    context.drawImage(image, crop.sx, crop.sy, crop.size, crop.size, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE)

    const blob = await new Promise<Blob | null>((resolve) => {
      if (typeof canvas.toBlob !== 'function') {
        resolve(null)
        return
      }
      canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.9)
    })

    if (!blob || !isAllowedAvatarSize(blob.size)) return null
    return blob
  } catch {
    return null
  } finally {
    if (objectUrl) config.revokeObjectURL(objectUrl)
  }
}
