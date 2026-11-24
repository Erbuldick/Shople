'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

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

    // W5: Brute-force protection
    if (failedAttempts >= 3 && lockoutTime > 0) {
      setError(`Слишком много попыток. Подождите ${lockoutTime} сек.`)
      return
    }

    setLoading(true)
    setError(null)

    const supabase = createClient()
    if (!supabase) {
      setError('Supabase not configured')
      setLoading(false)
      return
    }

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        const newAttempts = failedAttempts + 1
        setFailedAttempts(newAttempts)

        if (newAttempts >= 3) {
          // Lockout for 30 seconds
          setLockoutTime(30)
          const timer = setInterval(() => {
            setLockoutTime((prev) => {
              if (prev <= 1) {
                clearInterval(timer)
                setFailedAttempts(0)
                return 0
              }
              return prev - 1
            })
          }, 1000)
        }

        throw error
      }

      // Reset on success
      setFailedAttempts(0)
      setLockoutTime(0)

      router.push('/creatorstudio')
      router.refresh()
    } catch (err: any) {
      setError(err.message || 'Ошибка авторизации')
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
          disabled={failedAttempts >= 3 && lockoutTime > 0}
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
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          disabled={failedAttempts >= 3 && lockoutTime > 0}
          className="fade-input w-full disabled:opacity-50"
          placeholder="••••••••"
        />
      </div>

      {error && (
        <div className="text-sm text-white/70 bg-red-500/10 rounded-2xl p-3">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || (failedAttempts >= 3 && lockoutTime > 0)}
        className="fade-button w-full disabled:opacity-50"
      >
        {loading ? 'Вход...' : failedAttempts >= 3 && lockoutTime > 0 ? `Подождите ${lockoutTime} сек` : 'Войти'}
      </button>

      <p className="text-center text-sm text-white/40">
        Нет аккаунта?{' '}
        <a href="/register" className="text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors font-medium">
          Зарегистрироваться
        </a>
      </p>
    </form>
  )
}
