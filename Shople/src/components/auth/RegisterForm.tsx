'use client'

import { useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function RegisterForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false)
  const router = useRouter()

  // Таймер перехода после регистрации: снимаем при уходе со страницы
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current)
    },
    []
  )

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    setError(null)
    setSuccess(null)
    setNeedsEmailConfirm(false)

    const supabase = createBrowserClient()

    if (!supabase) {
      setError('Supabase не подключен. Проверьте .env файл')
      setLoading(false)
      return
    }

    if (password.length < 6) {
      setError('Пароль должен быть не короче 6 символов')
      setLoading(false)
      return
    }

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: email.split('@')[0] },
        },
      })

      if (signUpError) {
        if (
          signUpError.message?.includes('already registered') ||
          signUpError.message?.includes('already been used')
        ) {
          setError('Пользователь с таким email уже существует')
          return
        }
        setError(signUpError.message)
        return
      }

      // Supabase может не выдать сессию, если включено подтверждение email.
      // В этом случае аккаунт создан, но вход возможен только после подтверждения.
      const hasSession = !!data.session

      if (!hasSession) {
        setNeedsEmailConfirm(true)
        setSuccess(
          `Аккаунт создан. Мы отправили письмо на ${email.trim()} — перейдите по ссылке из него, чтобы активировать вход.`
        )
        return
      }

      // Сессия есть — профиль создаётся триггером handle_new_user()
      setSuccess('Аккаунт создан, вы вошли. Перенаправляем…')
      redirectTimerRef.current = setTimeout(() => {
        router.push('/')
        router.refresh()
      }, 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка регистрации')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleRegister} className="space-y-5">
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
          disabled={loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="you@example.com"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-white/50 mb-2">
          Пароль (мин. 6 символов)
        </label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          disabled={loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="••••••••"
        />
      </div>

      {error && (
        <div className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-2xl p-3">
          {error}
        </div>
      )}

      {success && (
        <div className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-3">
          {success}
        </div>
      )}

      {needsEmailConfirm && (
        <p className="text-xs text-white/40 leading-relaxed">
          Не пришло письмо? Проверьте папку «Спам». Администратор проекта может отключить
          подтверждение email в Supabase → Authentication → Sign In / Providers → Email.
        </p>
      )}

      <button type="submit" disabled={loading} className="fade-button w-full disabled:opacity-50">
        {loading ? 'Регистрация…' : 'Создать аккаунт'}
      </button>

      <p className="text-center text-sm text-white/40">
        Уже есть аккаунт?{' '}
        <a
          href="/login"
          className="text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors font-medium"
        >
          Войти
        </a>
      </p>
    </form>
  )
}
