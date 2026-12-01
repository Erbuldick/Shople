'use client'

import { useCallback, useState } from 'react'
import { CAPTCHA_ENABLED } from '@/lib/security/turnstile'
import TurnstileWidget from './TurnstileWidget'

/**
 * Запрос письма для сброса пароля.
 *
 * Ответ всегда одинаковый — «если такой адрес есть, письмо отправлено»: иначе
 * форма превращается в проверку, кто у нас зарегистрирован.
 */
export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (loading) return

      setLoading(true)
      setError(null)

      try {
        const res = await fetch('/api/auth/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), captchaToken }),
        })

        const data = (await res.json().catch(() => ({}))) as { error?: string }

        if (res.status === 429 || res.status === 403 || res.status === 400) {
          setError(data.error ?? 'Не удалось отправить письмо')
          return
        }

        setSent(true)
      } catch {
        setError('Ошибка сети. Проверьте соединение')
      } finally {
        setLoading(false)
      }
    },
    [email, captchaToken, loading]
  )

  if (sent) {
    return (
      <div role="status" className="space-y-4">
        <div className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-3">
          Если такой адрес зарегистрирован, мы отправили письмо со ссылкой для смены
          пароля. Ссылка действует ограниченное время.
        </div>
        <p className="text-xs text-white/40">
          Не пришло? Проверьте «Спам» и попробуйте снова через пару минут.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="reset-email" className="block text-sm font-medium text-white/50 mb-2">
          Email
        </label>
        <input
          id="reset-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          maxLength={254}
          disabled={loading}
          className="fade-input w-full disabled:opacity-50"
          placeholder="you@example.com"
        />
      </div>

      {CAPTCHA_ENABLED && <TurnstileWidget onToken={setCaptchaToken} />}

      {error && (
        <div
          role="alert"
          className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-2xl p-3"
        >
          {error}
        </div>
      )}

      <button type="submit" disabled={loading} className="fade-button w-full disabled:opacity-50">
        {loading ? 'Отправляем…' : 'Отправить ссылку'}
      </button>
    </form>
  )
}
