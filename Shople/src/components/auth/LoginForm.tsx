'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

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

export default function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [lockoutTime, setLockoutTime] = useState(0)
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()

    if (failedAttempts >= 3 && lockoutTime > 0) {
      setError(`Слишком много попыток. Подождите ${lockoutTime} сек.`)
      return
    }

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
        setFailedAttempts((prev) => {
          const next = prev + 1
          if (next >= 3) {
            setLockoutTime(30)
            const timer = setInterval(() => {
              setLockoutTime((prevTime) => {
                if (prevTime <= 1) {
                  clearInterval(timer)
                  setFailedAttempts(0)
                  return 0
                }
                return prevTime - 1
              })
            }, 1000)
          }
          return next
        })

        setError(humanizeAuthError(signInError.message))
        return
      }

      setFailedAttempts(0)
      setLockoutTime(0)

      // Возвращаем туда, откуда пришли (middleware кладёт ?redirect=)
      const redirectTo =
        new URLSearchParams(window.location.search).get('redirect') || '/'
      router.push(redirectTo)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка авторизации')
    } finally {
      setLoading(false)
    }
  }

  const isLocked = failedAttempts >= 3 && lockoutTime > 0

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
