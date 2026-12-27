'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CAPTCHA_ENABLED } from '@/lib/security/turnstile'
import {
  checkPassword,
  describePasswordIssues,
  passwordStrengthLabel,
} from '@/lib/auth/password'
import TurnstileWidget from './TurnstileWidget'

/**
 * Регистрация через `/api/auth/register`.
 *
 * Пароль проверяется здесь для подсказок, а окончательное решение принимает
 * сервер по той же политике. Индикатор силы не заменяет правила: список
 * требований виден всегда.
 */
export default function RegisterForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [issues, setIssues] = useState<string[]>([])
  const [success, setSuccess] = useState<string | null>(null)
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false)
  const [lockout, setLockout] = useState(0)

  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current)
    },
    []
  )

  useEffect(() => {
    if (lockout <= 0) return

    const timer = setTimeout(() => setLockout((prev) => Math.max(0, prev - 1)), 1000)
    return () => clearTimeout(timer)
  }, [lockout])

  // Подсказки пересчитываются на каждый символ: пользователь видит, что осталось
  const check = useMemo(() => checkPassword(password, email), [password, email])
  const hints = useMemo(() => describePasswordIssues(check), [check])

  const handleRegister = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (loading || lockout > 0) return

      setLoading(true)
      setError(null)
      setSuccess(null)
      setNeedsEmailConfirm(false)
      setIssues([])

      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password, captchaToken }),
        })

        const data = (await res.json().catch(() => ({}))) as {
          error?: string
          issues?: string[]
          retryAfter?: number
          needsEmailConfirm?: boolean
        }

        if (res.status === 429) {
          setLockout(data.retryAfter ?? 60)
          setError(data.error ?? 'Слишком много попыток')
          return
        }

        if (!res.ok) {
          setError(data.error ?? 'Не удалось создать аккаунт')
          if (data.issues?.length) {
            setIssues(hints.length ? hints : ['Проверьте требования к паролю'])
          }
          return
        }

        setNeedsEmailConfirm(Boolean(data.needsEmailConfirm))
        setSuccess(
          data.needsEmailConfirm
            ? `Аккаунт создан. Мы отправили письмо на ${email.trim()} — перейдите по ссылке из него, чтобы активировать вход.`
            : 'Аккаунт создан, вы вошли. Перенаправляем…'
        )

        if (!data.needsEmailConfirm) {
          redirectTimerRef.current = setTimeout(() => {
            router.push('/')
            router.refresh()
          }, 1200)
        }
      } catch {
        setError('Ошибка сети. Проверьте соединение')
      } finally {
        setLoading(false)
      }
    },
    [email, password, captchaToken, loading, lockout, hints, router]
  )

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
          maxLength={254}
          disabled={loading || lockout > 0}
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
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={10}
          maxLength={200}
          disabled={loading || lockout > 0}
          className="fade-input w-full disabled:opacity-50"
          placeholder="Минимум 10 символов"
          aria-describedby="password-hints"
        />

        {/* Индикатор силы: 4 сегмента, подпись словами */}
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

        <ul id="password-hints" className="mt-2 space-y-0.5 text-[11px] text-white/35">
          {hints.length === 0 ? (
            <li className="text-emerald-400/80">Пароль подходит</li>
          ) : (
            hints.map((hint) => <li key={hint}>· {hint}</li>)
          )}
        </ul>
      </div>

      {CAPTCHA_ENABLED && <TurnstileWidget onToken={setCaptchaToken} />}

      {error && (
        <div
          role="alert"
          className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-2xl p-3"
        >
          {error}
          {issues.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-xs text-white/50">
              {issues.map((issue) => (
                <li key={issue}>· {issue}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-3"
        >
          {success}
        </div>
      )}

      {needsEmailConfirm && (
        <p className="text-xs text-white/40 leading-relaxed">
          Не пришло письмо? Проверьте папку «Спам». Повторно запросить письмо можно
          на странице входа, нажав «Забыли пароль?».
        </p>
      )}

      <button
        type="submit"
        disabled={loading || lockout > 0 || !check.ok}
        className="fade-button w-full disabled:opacity-50"
      >
        {loading ? 'Регистрация…' : lockout > 0 ? `Подождите ${lockout} сек` : 'Создать аккаунт'}
      </button>

      <p className="text-center text-sm text-white/40">
        Уже есть аккаунт?{' '}
        <Link
          href="/login"
          className="text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors font-medium"
        >
          Войти
        </Link>
      </p>
    </form>
  )
}
