'use client'

import Link from 'next/link'

interface ErrorStateProps {
  /** Короткий заголовок: что не получилось */
  title?: string
  /** Одно предложение: что сделать */
  description?: string
  /** Перезапросить данные (обычно `reset` из error.tsx) */
  onRetry?: () => void
  retryLabel?: string
  /** Технический идентификатор инцидента — для обращения в поддержку */
  digest?: string
  /** Ссылка-выход: например, «На главную» */
  fallbackHref?: string
  fallbackLabel?: string
  className?: string
}

/**
 * Состояние ошибки загрузки: объяснение + кнопка «Повторить».
 *
 * Раньше при сбое пользователь видел пустой экран или «здесь пока ничего нет»
 * и не понимал, что произошло. Пустой результат и ошибка — разные вещи.
 */
export default function ErrorState({
  title = 'Не удалось загрузить',
  description = 'Проверьте соединение и попробуйте ещё раз — данные не потеряны.',
  onRetry,
  retryLabel = 'Повторить',
  digest,
  fallbackHref = '/',
  fallbackLabel = 'На главную',
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      data-testid="error-state"
      className={`flex min-h-[60vh] flex-col items-center justify-center px-4 py-16 text-center ${className}`}
    >
      <div aria-hidden="true" className="text-5xl mb-5 opacity-60">
        ⚠️
      </div>

      <h2 className="text-xl md:text-2xl font-semibold text-white/85 mb-2">{title}</h2>
      <p className="text-sm text-white/45 max-w-sm mb-7 leading-relaxed">{description}</p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-5 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]"
          >
            {retryLabel}
          </button>
        )}
        <Link
          href={fallbackHref}
          className="px-5 py-2.5 rounded-2xl bg-white/5 text-white/70 text-sm hover:bg-white/10 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          {fallbackLabel}
        </Link>
      </div>

      {digest && (
        <p className="mt-6 text-[11px] text-white/25">
          Код ошибки: <span className="font-mono">{digest}</span>
        </p>
      )}
    </div>
  )
}
