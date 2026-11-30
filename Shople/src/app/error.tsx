'use client'

import { useEffect } from 'react'
import ErrorState from '@/components/ui/ErrorState'

/**
 * Граница ошибок всего приложения (под root layout).
 *
 * Срабатывает, когда серверный компонент не смог получить данные: сбой базы,
 * недоступный Supabase, истёкшая сессия. `reset()` перерисовывает сегмент,
 * поэтому «Повторить» перезапрашивает данные, а не перезагружает страницу.
 */
export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // В консоли остаётся полный стек; пользователю показываем только суть
    console.error('Page render failed:', error)
  }, [error])

  return (
    <main className="min-h-screen bg-[var(--background)]">
      <ErrorState
        title="Страница не загрузилась"
        description="Сервер не отдал данные. Попробуйте ещё раз — если не поможет, вернитесь через минуту."
        onRetry={reset}
        digest={error.digest}
      />
    </main>
  )
}
