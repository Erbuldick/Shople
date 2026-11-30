/**
 * Один способ поделиться ссылкой на видео.
 *
 * Раньше кнопка «Поделиться» дергала только `navigator.share`, и там,
 * где Web Share API нет (Firefox, часть десктопных Chrome), не происходило
 * вообще ничего — без ошибки и без обратной связи. Теперь есть fallback
 * на буфер обмена, а вызывающий код получает результат и может показать
 * «Ссылка скопирована».
 */

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'unsupported'

export interface SharePayload {
  title?: string
  url: string
}

interface ShareCapableNavigator {
  share?: (data: { title?: string; url?: string }) => Promise<void>
  clipboard?: { writeText?: (text: string) => Promise<void> }
}

function getNavigator(): ShareCapableNavigator | null {
  if (typeof navigator === 'undefined') return null
  return navigator as unknown as ShareCapableNavigator
}

/** Абсолютная ссылка на публичную страницу видео. */
export function videoShareUrl(videoId: string, origin?: string): string {
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '')
  return `${base}/video/${videoId}`
}

/** Копирует текст в буфер обмена. false — если браузер не дал. */
export async function copyToClipboard(text: string): Promise<boolean> {
  const nav = getNavigator()
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text)
      return true
    }
  } catch {
    // Ниже пробуем старый путь
  }

  // Fallback для окружений без Clipboard API
  if (typeof document === 'undefined') return false
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand?.('copy') ?? false
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

/**
 * Поделиться ссылкой: системный шер-шит, иначе буфер обмена.
 * Отмена пользователем в шер-шите — это `cancelled`, а не ошибка.
 */
export async function shareVideo({ title, url }: SharePayload): Promise<ShareOutcome> {
  const nav = getNavigator()

  if (nav?.share) {
    try {
      await nav.share({ title, url })
      return 'shared'
    } catch (error) {
      const name = (error as { name?: string } | null)?.name
      if (name === 'AbortError') return 'cancelled'
      // NotAllowedError/TypeError — шер-шит недоступен, пробуем копирование
    }
  }

  return (await copyToClipboard(url)) ? 'copied' : 'unsupported'
}
