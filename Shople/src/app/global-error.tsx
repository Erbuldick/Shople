'use client'

/**
 * Последняя линия обороны: ошибка в самом root layout.
 *
 * Такой сбой не ловит `error.tsx` — здесь нельзя использовать ни провайдеры,
 * ни компоненты навигации, поэтому разметка минимальная и самодостаточная.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="ru" className="dark">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
          background: '#000',
          color: '#fff',
          fontFamily: 'system-ui, sans-serif',
          textAlign: 'center',
          padding: '24px',
        }}
      >
        <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Shople не загрузился</h1>
        <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.5)', margin: 0, maxWidth: 420 }}>
          Ошибка в базовом слое приложения. Попробуйте перезагрузить страницу.
        </p>
        <button
          type="button"
          onClick={reset}
          style={{
            marginTop: 8,
            padding: '10px 20px',
            borderRadius: 16,
            border: 'none',
            background: '#06b6d4',
            color: '#fff',
            fontSize: 14,
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          Перезагрузить
        </button>
        {error.digest && (
          <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.25)', margin: 0 }}>
            Код ошибки: {error.digest}
          </p>
        )}
      </body>
    </html>
  )
}
