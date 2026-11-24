'use client'

import { useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function RegisterForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return // защита от повторных кликов
    setLoading(true)
    setError(null)

    const supabase = createBrowserClient()

    if (!supabase) {
      setError('Supabase не подключен. Проверьте .env файл')
      setLoading(false)
      return
    }

    try {
      // Регистрация через Supabase Auth
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: email.split('@')[0],
          },
        },
      })

      if (signUpError) {
        // Если email уже зарегистрирован — перенаправляем на вход
        if (signUpError.message?.includes('already registered') || 
            signUpError.message?.includes('already been used')) {
          setError('Пользователь с таким email уже существует. Перенаправляю на вход...')
          setTimeout(() => router.push('/login'), 2000)
          return
        }
        throw signUpError
      }

      // Создаём профиль сразу после успешной регистрации
      // Триггер handle_new_user() уже делает это, но дублируем для надёжности
      if (data.user?.id) {
        const { error: profileError } = await supabase
          .from('profiles')
          .upsert({
            id: data.user.id,
            display_name: email.split('@')[0],
          })

        if (profileError) {
          // Не блокируем, просто логируем
          console.warn('Profile creation warning:', profileError.message)
        }
      }

      // Показываем сообщение об успехе
      setError('✅ Регистрация успешна! Теперь вы можете войти.')
      setTimeout(() => router.push('/login'), 2000)
    } catch (err: any) {
      setError(err.message || 'Ошибка регистрации')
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
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="fade-input w-full"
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
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          className="fade-input w-full"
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
        disabled={loading}
        className="fade-button w-full"
      >
        {loading ? 'Регистрация...' : 'Создать аккаунт'}
      </button>

      <p className="text-center text-sm text-white/40">
        Уже есть аккаунт?{' '}
        <a href="/login" className="text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors font-medium">
          Войти
        </a>
      </p>
    </form>
  )
}
