'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { safeRedirectPath } from '@/lib/safe-redirect'
import { CAPTCHA_ENABLED } from '@/lib/security/turnstile'
import TurnstileWidget from './TurnstileWidget'

/** Пауза после отказа сервера: сервер прислал Retry-After. */
const DEFAULT_LOCKOUT_SECONDS = 30

export default function LoginForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false)
  const [lockout, setLockout] = useState(0)

  // Обратный отсчёт блокировки — один таймер с очисткой
  useEffect(() => {
    if (lockout <= 0) return

    const timer = setTimeout(() => setLockout((prev) => Math.max(0, prev - 1)), 1000)
    return () => clearTimeout(timer)
  }, [lockout])

  const isLocked = lockout > 0

  const handleLogin = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (loading || isLocked) return

      setLoading(true)
      setError(null)
      setNeedsEmailConfirm(false)

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            password,
            captchaToken,
          }),
        })

        const data = (await res.json().catch(() => ({}))) as {
          error?: string
          code?: string
          retryAfter?: number
        }

        if (res.status === 429) {
          setLockout(data.retryAfter ?? DEFAULT_LOCKOUT_SECONDS)
          setError(data.error ?? 'Слишком много попыток')
          return
        }

        if (!res.ok) {
          if (data.code === 'email_not_confirmed') setNeedsEmailConfirm(true)
          setError(data.error ?? 'Не удалось войти')
          return
        }

        const redirectTo = safeRedirectPath(
          new URLSearchParams(window.location.search).get('redirect')
        )
        router.push(redirectTo)
        router.refresh()
      } catch {
        setError('Ошибка сети. Проверьте соединение')
      } finally {
        setLoading(false)
      }
    },
    [email, password, captchaToken, loading, isLocked, router]
  )

  return (
    <form onSubmit={handleLogin} className="space-y-5">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-white/50 mb-2">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          maxLength={254}
          disabled={isLocked || loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="you@example.com"
          aria-invalid={Boolean(error)}
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between mb-2">
          <label htmlFor="password" className="block text-sm font-medium text-white/50">
            Пароль
          </label>
          <Link
            href="/auth/forgot"
            className="text-xs text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors"
          >
            Забыли пароль?
          </Link>
        </div>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          maxLength={200}
          disabled={isLocked || loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="••••••••"
        />
      </div>

      {CAPTCHA_ENABLED && <TurnstileWidget onToken={setCaptchaToken} />}

      {error && (
        <div
          role="alert"
          className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-2xl p-3"
        >
          {error}
          {needsEmailConfirm && (
            <p className="mt-2 text-xs text-white/50">
              Письмо идёт до нескольких минут — проверьте папку «Спам».
            </p>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || isLocked}
        className="fade-button w-full disabled:opacity-50"
      >
        {loading ? 'Вход…' : isLocked ? `Подождите ${lockout} сек` : 'Войти'}
      </button>

      <p className="text-center text-sm text-white/40">
        Нет аккаунта?{' '}
        <Link
          href="/register"
          className="text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors font-medium"
        >
          Зарегистрироваться
        </Link>
      </p>
    </form>
  )
}
