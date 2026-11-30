'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { shareVideo, videoShareUrl } from '@/lib/share'

/** Сколько держать подсказку «Ссылка скопирована». */
const NOTICE_MS = 2200

export interface ShareVideoHook {
  /** Поделиться видео: шер-шит или буфер обмена. */
  share: (videoId: string, title?: string) => Promise<void>
  /** Текст подсказки или null. */
  notice: string | null
}

/**
 * Единая точка «Поделиться» для ленты и страницы видео.
 *
 * Там, где нет Web Share API, кнопка раньше молча ничего не делала.
 * Теперь ссылка копируется, а пользователь видит подтверждение.
 */
export function useShareVideo(): ShareVideoHook {
  const [notice, setNotice] = useState<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    },
    []
  )

  const showNotice = useCallback((text: string) => {
    setNotice(text)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setNotice(null), NOTICE_MS)
  }, [])

  const share = useCallback(
    async (videoId: string, title?: string) => {
      const outcome = await shareVideo({ url: videoShareUrl(videoId), title })

      if (outcome === 'copied') showNotice('Ссылка скопирована')
      else if (outcome === 'unsupported') showNotice('Не удалось поделиться')
    },
    [showNotice]
  )

  return { share, notice }
}
