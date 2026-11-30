/**
 * Определение типа видео-источника.
 *
 * Проверка `url.endsWith('.m3u8')` ломалась на ссылках с query-строкой
 * (`…/index.m3u8?token=…`): такой HLS-плейлист уходил в `<video src>` напрямую
 * и на десктопе не играл вовсе.
 */
export function isHlsUrl(url: string | null | undefined): boolean {
  if (!url) return false

  try {
    // База нужна только для относительных ссылок; абсолютные не меняются
    const path = new URL(url, 'http://localhost').pathname
    return /\.m3u8$/i.test(path)
  } catch {
    return /\.m3u8(\?|#|$)/i.test(url)
  }
}
