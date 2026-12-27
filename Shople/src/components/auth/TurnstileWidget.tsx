'use client'

import { useEffect, useRef } from 'react'
import { TURNSTILE_SCRIPT_URL, TURNSTILE_SITE_KEY } from '@/lib/security/turnstile'

/**
 * Виджет Cloudflare Turnstile.
 *
 * Рендерится только если задан `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: без ключей
 * (локальная разработка, тесты, CI) капчи на странице нет, а сервер так же
 * пропускает проверку. Скрипт грузится `render=explicit`, чтобы мы сами
 * управляли моментом и не ловили «widget already rendered».
 */

const SITE_KEY = TURNSTILE_SITE_KEY

declare global {
  interface Window {
    turnstile?: {
      render: (
        element: HTMLElement,
        options: {
          sitekey: string
          callback?: (token: string) => void
          'expired-callback'?: () => void
          'error-callback'?: () => void
          theme?: 'auto' | 'light' | 'dark'
          language?: string
        }
      ) => string
      reset: (widgetId?: string) => void
      remove: (widgetId?: string) => void
    }
  }
}

interface TurnstileWidgetProps {
  onToken: (token: string | null) => void
}

export default function TurnstileWidget({ onToken }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!SITE_KEY || !containerRef.current) return

    let cancelled = false

    const render = () => {
      if (cancelled || !window.turnstile || !containerRef.current) return
      if (widgetIdRef.current) return

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        theme: 'dark',
        language: 'ru',
        callback: (token) => onToken(token),
        'expired-callback': () => onToken(null),
        'error-callback': () => onToken(null),
      })
    }

    if (window.turnstile) {
      render()
    } else {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${TURNSTILE_SCRIPT_URL}"]`
      )

      if (existing) {
        existing.addEventListener('load', render)
      } else {
        const script = document.createElement('script')
        script.src = TURNSTILE_SCRIPT_URL
        script.async = true
        script.defer = true
        script.addEventListener('load', render)
        document.head.appendChild(script)
      }
    }

    return () => {
      cancelled = true
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
  }, [onToken])

  if (!SITE_KEY) return null

  return <div ref={containerRef} className="flex justify-center" data-testid="turnstile" />
}
