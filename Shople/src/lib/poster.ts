/**
 * Обложка видео: кадр из самого ролика, снятый в браузере автора.
 *
 * Серверный ffmpeg на бесплатном плане недоступен, а VdoHide (спека 0003)
 * ждёт ключ. Браузер уже умеет декодировать видео — значит, обложку можно
 * сделать на клиенте: взять кадр, обрезать по 9:16 и отдать JPEG.
 *
 * Захват кадра — best effort: если браузер не смог декодировать файл, загрузка
 * продолжается без обложки. Поэтому все ошибки гасятся, а результат — `null`.
 */
import {
  MAX_POSTER_SIZE_BYTES,
  POSTER_MIME_TYPES,
  POSTER_WIDTH,
} from './constants'

/** Пропорция кадра ленты — обложка должна совпадать с рамкой 9:16. */
export const POSTER_ASPECT = 9 / 16
/** Сколько ждём события медиа-элемента, прежде чем сдаться. */
export const POSTER_TIMEOUT_MS = 4000

export interface PosterCrop {
  /** Левый верхний угол области источника. */
  sx: number
  sy: number
  /** Размер области источника. */
  sw: number
  sh: number
  /** Размер результата. */
  width: number
  height: number
}

/**
 * Центральная обрезка кадра под 9:16.
 *
 * Горизонтальное видео режем по бокам, вертикальное — сверху и снизу,
 * квадратное — по бокам. Размер результата ограничен `POSTER_WIDTH`,
 * меньшие кадры не растягиваем.
 */
export function computePosterCrop(
  videoWidth: number,
  videoHeight: number,
  maxWidth: number = POSTER_WIDTH
): PosterCrop | null {
  if (!Number.isFinite(videoWidth) || !Number.isFinite(videoHeight)) return null
  if (videoWidth <= 0 || videoHeight <= 0) return null

  const sourceAspect = videoWidth / videoHeight

  let sw = videoWidth
  let sh = videoHeight

  if (sourceAspect > POSTER_ASPECT) {
    // Широкий кадр: срезаем бока
    sw = videoHeight * POSTER_ASPECT
  } else if (sourceAspect < POSTER_ASPECT) {
    // Высокий кадр: срезаем верх и низ
    sh = videoWidth / POSTER_ASPECT
  }

  const width = Math.min(maxWidth, Math.round(sw))
  const height = Math.round(width / POSTER_ASPECT)

  return {
    sx: Math.round((videoWidth - sw) / 2),
    sy: Math.round((videoHeight - sh) / 2),
    sw: Math.round(sw),
    sh: Math.round(sh),
    width,
    height,
  }
}

/** Допустим ли файл как обложка (проверяется и на сервере). */
export function isAllowedPosterType(type: string | null | undefined): boolean {
  return !!type && (POSTER_MIME_TYPES as readonly string[]).includes(type)
}

export function isAllowedPosterSize(size: number): boolean {
  return Number.isFinite(size) && size > 0 && size <= MAX_POSTER_SIZE_BYTES
}

/** Имя файла обложки: одинаковое у клиента и сервера. */
export function posterFileName(stamp: number = Date.now()): string {
  return `poster-${stamp}.jpg`
}

export interface PosterCaptureEnv {
  createVideo: () => HTMLVideoElement
  createCanvas: (width: number, height: number) => HTMLCanvasElement
  createObjectURL: (blob: Blob) => string
  revokeObjectURL: (url: string) => void
  timeoutMs: number
}

function defaultEnv(): PosterCaptureEnv {
  return {
    createVideo: () => document.createElement('video'),
    createCanvas: (width, height) => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      return canvas
    },
    createObjectURL: (blob) => URL.createObjectURL(blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    timeoutMs: POSTER_TIMEOUT_MS,
  }
}

/** Ждём событие медиа-элемента, но не дольше таймаута. */
function waitForEvent(
  target: HTMLVideoElement,
  event: string,
  timeoutMs: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    let done = false

    const finish = (error?: Error) => {
      if (done) return
      done = true
      target.removeEventListener(event, onEvent)
      target.removeEventListener('error', onError)
      clearTimeout(timer)
      error ? reject(error) : resolve()
    }

    const onEvent = () => finish()
    const onError = () => finish(new Error(`${event}: media error`))
    const timer = setTimeout(() => finish(new Error(`${event}: timeout`)), timeoutMs)

    target.addEventListener(event, onEvent, { once: true })
    target.addEventListener('error', onError, { once: true })
  })
}

/**
 * Снимает кадр видео и возвращает JPEG-обложку.
 * `null` — кадр снять не удалось (не декодируется, нет canvas, таймаут).
 */
export async function capturePoster(
  file: Blob,
  env: Partial<PosterCaptureEnv> = {}
): Promise<Blob | null> {
  const config: PosterCaptureEnv = { ...defaultEnv(), ...env }
  let video: HTMLVideoElement | null = null
  let objectUrl: string | null = null

  try {
    objectUrl = config.createObjectURL(file)
    video = config.createVideo()
    video.preload = 'auto'
    video.muted = true
    video.playsInline = true
    video.crossOrigin = 'anonymous'

    const ready = waitForEvent(video, 'loadeddata', config.timeoutMs)
    video.src = objectUrl
    await ready

    // Кадр с середины первой секунды: первый кадр часто чёрный (фейд-ин)
    const duration = Number.isFinite(video.duration) ? video.duration : 0
    const target = duration > 0 ? Math.min(1, duration * 0.1) : 0
    if (target > 0) {
      const seeked = waitForEvent(video, 'seeked', config.timeoutMs)
      video.currentTime = target
      await seeked
    }

    const crop = computePosterCrop(video.videoWidth, video.videoHeight)
    if (!crop) return null

    const canvas = config.createCanvas(crop.width, crop.height)
    const context = canvas.getContext('2d')
    if (!context) return null

    context.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.width, crop.height)

    const blob = await new Promise<Blob | null>((resolve) => {
      if (typeof canvas.toBlob !== 'function') {
        resolve(null)
        return
      }
      canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.82)
    })

    if (!blob || !isAllowedPosterSize(blob.size)) return null
    return blob
  } catch {
    return null
  } finally {
    if (video) {
      video.removeAttribute('src')
      video.load?.()
    }
    if (objectUrl) config.revokeObjectURL(objectUrl)
  }
}
