'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { safeRedirectPath } from '@/lib/safe-redirect'

/** Понятные сообщения вместо сырых ошибок Supabase */
function humanizeAuthError(message: string): string {
  const m = message.toLowerCase()

  if (m.includes('email not confirmed')) {
    return 'Email не подтверждён. Проверьте почту и перейдите по ссылке из письма.'
  }
  if (m.includes('invalid login credentials')) {
    return 'Неверный email или пароль. Если вы только что зарегистрировались — сначала подтвердите email.'
  }
  if (m.includes('too many requests') || m.includes('rate limit')) {
    return 'Слишком много попыток. Подождите минуту и попробуйте снова.'
  }
  return message
}

/** После скольких неудач включается пауза. */
const MAX_ATTEMPTS = 3
/** Длительность паузы в секундах. */
const LOCKOUT_SECONDS = 30

export default function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [lockoutTime, setLockoutTime] = useState(0)
  const router = useRouter()

  // Обратный отсчёт — один таймер с очисткой, а не setInterval внутри updater
  useEffect(() => {
    if (lockoutTime <= 0) return

    const timer = setTimeout(() => {
      setLockoutTime((prev) => Math.max(0, prev - 1))
    }, 1000)

    return () => clearTimeout(timer)
  }, [lockoutTime])

  const isLocked = lockoutTime > 0

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isLocked) {
      setError(`Слишком много попыток. Подождите ${lockoutTime} сек.`)
      return
    }
    if (loading) return

    setLoading(true)
    setError(null)

    const supabase = createClient()
    if (!supabase) {
      setError('Supabase не настроен')
      setLoading(false)
      return
    }

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (signInError) {
        const nextAttempts = failedAttempts + 1
        setFailedAttempts(nextAttempts)
        if (nextAttempts >= MAX_ATTEMPTS) setLockoutTime(LOCKOUT_SECONDS)

        setError(humanizeAuthError(signInError.message))
        return
      }

      setFailedAttempts(0)
      setLockoutTime(0)

      // Возвращаем туда, откуда пришли (middleware кладёт ?redirect=)
      const redirectTo = safeRedirectPath(
        new URLSearchParams(window.location.search).get('redirect')
      )
      router.push(redirectTo)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка авторизации')
    } finally {
      setLoading(false)
    }
  }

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
          disabled={isLocked || loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="you@example.com"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-white/50 mb-2">
          Пароль
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          disabled={isLocked || loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="••••••••"
        />
      </div>

      {error && (
        <div className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-2xl p-3">
          {error}
        </div>
      )}

      <button type="submit" disabled={loading || isLocked} className="fade-button w-full disabled:opacity-50">
        {loading ? 'Вход…' : isLocked ? `Подождите ${lockoutTime} сек` : 'Войти'}
      </button>

      <p className="text-center text-sm text-white/40">
        Нет аккаунта?{' '}
        <a
          href="/register"
          className="text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors font-medium"
        >
          Зарегистрироваться
        </a>
      </p>
    </form>
  )
}
