'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import {
  checkPassword,
  describePasswordIssues,
  passwordStrengthLabel,
} from '@/lib/auth/password'

/**
 * Установка нового пароля по ссылке из письма.
 *
 * Supabase присылает ссылку с `?code=` (PKCE) — его нужно обменять на сессию.
 * Старый формат с `#access_token=` тоже поддерживаем: пользователи приходят по
 * письмам, отправленным до перехода на PKCE.
 */
type Phase = 'preparing' | 'ready' | 'invalid' | 'done'

export default function ResetPasswordForm() {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>('preparing')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const prepare = async () => {
      const supabase = createBrowserClient()
      if (!supabase) {
        if (!cancelled) setPhase('invalid')
        return
      }

      const url = new URL(window.location.href)
      const code = url.searchParams.get('code')
      const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
      const accessToken = hash.get('access_token')
      const refreshToken = hash.get('refresh_token')

      try {
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
          if (exchangeError) throw exchangeError
        } else if (accessToken && refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          if (sessionError) throw sessionError
        } else {
          // Ссылки нет — возможно, пользователь открыл страницу вручную:
          // работаем, только если сессия уже есть
          const { data } = await supabase.auth.getUser()
          if (!data.user) throw new Error('no session')
        }

        // Токены уже не нужны в адресной строке
        window.history.replaceState(null, '', '/auth/reset')
        if (!cancelled) setPhase('ready')
      } catch {
        if (!cancelled) setPhase('invalid')
      }
    }

    void prepare()
    return () => {
      cancelled = true
    }
  }, [])

  const check = useMemo(() => checkPassword(password), [password])
  const hints = useMemo(() => describePasswordIssues(check), [check])
  const mismatch = confirm.length > 0 && confirm !== password

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (loading || !check.ok || mismatch) return

      setLoading(true)
      setError(null)

      try {
        const supabase = createBrowserClient()
        if (!supabase) {
          setError('Сервис недоступен')
          return
        }

        const { error: updateError } = await supabase.auth.updateUser({ password })

        if (updateError) {
          setError(updateError.message)
          return
        }

        setPhase('done')
        setTimeout(() => {
          router.push('/login')
          router.refresh()
        }, 1500)
      } catch {
        setError('Не удалось обновить пароль')
      } finally {
        setLoading(false)
      }
    },
    [password, check.ok, mismatch, loading, router]
  )

  if (phase === 'preparing') {
    return <p className="text-sm text-white/40">Проверяем ссылку…</p>
  }

  if (phase === 'invalid') {
    return (
      <div role="alert" className="space-y-4">
        <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-2xl p-3">
          Ссылка недействительна или истекла. Запросите новое письмо — оно придёт
          на тот же адрес.
        </p>
        <a
          href="/auth/forgot"
          className="block text-center text-sm text-[var(--accent)] hover:underline"
        >
          Запросить новое письмо
        </a>
      </div>
    )
  }

  if (phase === 'done') {
    return (
      <p role="status" className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-3">
        Пароль обновлён. Перенаправляем ко входу…
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="new-password" className="block text-sm font-medium text-white/50 mb-2">
          Новый пароль
        </label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={10}
          maxLength={200}
          disabled={loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="Минимум 10 символов"
          aria-describedby="new-password-hints"
        />

        <div className="mt-2 flex items-center gap-2" aria-hidden="true">
          <div className="flex gap-1 flex-1">
            {[1, 2, 3, 4].map((segment) => (
              <span
                key={segment}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  check.score >= segment
                    ? check.score >= 3
                      ? 'bg-emerald-400'
                      : check.score === 2
                        ? 'bg-amber-400'
                        : 'bg-red-400'
                    : 'bg-white/10'
                }`}
              />
            ))}
          </div>
          <span className="text-[11px] text-white/40 w-16 text-right">
            {password ? passwordStrengthLabel(check.score) : '—'}
          </span>
        </div>

        <ul id="new-password-hints" className="mt-2 space-y-0.5 text-[11px] text-white/35">
          {hints.length === 0 ? (
            <li className="text-emerald-400/80">Пароль подходит</li>
          ) : (
            hints.map((hint) => <li key={hint}>· {hint}</li>)
          )}
        </ul>
      </div>

      <div>
        <label htmlFor="confirm-password" className="block text-sm font-medium text-white/50 mb-2">
          Повторите пароль
        </label>
        <input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          disabled={loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="Ещё раз"
          aria-invalid={mismatch}
        />
        {mismatch && <p className="mt-1 text-[11px] text-red-400">Пароли не совпадают</p>}
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-2xl p-3"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !check.ok || mismatch}
        className="fade-button w-full disabled:opacity-50"
      >
        {loading ? 'Сохраняем…' : 'Сохранить пароль'}
      </button>
    </form>
  )
}
