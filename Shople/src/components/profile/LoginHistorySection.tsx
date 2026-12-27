'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { describeAuthEvent, type AuthEvent } from '@/lib/api/auth-events'

interface LoginHistorySectionProps {
  /** Сколько событий показывать. */
  limit?: number
}

function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return date.toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Раздел «Безопасность» в настройках.
 *
 * Две вещи, которые нужны пользователю: понять, не заходил ли кто-то чужой
 * (история), и закрыть все сессии одной кнопкой. Пароли и токены здесь не
 * показываются — только устройства, время и факт успеха.
 *
 * История грузится с `/api/auth/events`: страница настроек клиентская, а RLS
 * всё равно отдаёт только свои строки.
 */
export default function LoginHistorySection({ limit = 10 }: LoginHistorySectionProps) {
  const router = useRouter()
  const [events, setEvents] = useState<AuthEvent[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let alive = true

    const load = async () => {
      try {
        const res = await fetch('/api/auth/events')
        if (!alive) return

        if (!res.ok) {
          setStatus('error')
          return
        }

        const data = (await res.json()) as { events?: AuthEvent[] }
        if (!alive) return

        setEvents((data.events ?? []).slice(0, limit))
        setStatus('ready')
      } catch {
        if (alive) setStatus('error')
      }
    }

    void load()
    return () => {
      alive = false
    }
  }, [limit])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 3000)
    return () => clearTimeout(timer)
  }, [notice])

  const handleLogoutAll = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/auth/logout-all', { method: 'POST' })
      const data = (await res.json().catch(() => ({}))) as { error?: string }

      if (!res.ok) {
        setError(data.error ?? 'Не удалось завершить сессии')
        return
      }

      setConfirming(false)
      setNotice('Все сессии завершены')
      // Сессия отозвана — возвращаем ко входу
      router.push('/login')
      router.refresh()
    } catch {
      setError('Ошибка сети')
    } finally {
      setLoading(false)
    }
  }, [router])

  return (
    <section className="fade-card p-6 fade-up" data-testid="login-history">
      <h2 className="text-xl text-white font-bold mb-2">История входов</h2>
      <p className="text-sm text-white/40 mb-6">
        Последние входы и управление сессиями
      </p>

      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-white/70">Последние входы</h3>
            {!confirming ? (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="text-xs px-3 py-1.5 rounded-lg bg-white/10 text-white/75 hover:bg-white/20 transition-colors"
              >
                Выйти на всех устройствах
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-white/60">Завершить все сессии?</span>
                <button
                  type="button"
                  onClick={() => void handleLogoutAll()}
                  disabled={loading}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-red-500 text-white disabled:opacity-50"
                >
                  {loading ? 'Завершаем…' : 'Да'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  disabled={loading}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-white/10 text-white/70"
                >
                  Нет
                </button>
              </div>
            )}
          </div>

          {status === 'loading' ? (
            <p className="text-sm text-white/40">Загрузка истории…</p>
          ) : status === 'error' ? (
            <p className="text-sm text-white/40">
              Не удалось загрузить историю входов. Обновите страницу позже.
            </p>
          ) : events.length === 0 ? (
            <p className="text-sm text-white/40">Записей пока нет.</p>
          ) : (
            <ul className="space-y-1.5" data-testid="auth-events">
              {events.map((event) => (
                <li
                  key={event.id}
                  data-testid="auth-event-row"
                  className="flex items-start gap-2.5 py-1.5 border-b border-white/[0.04] last:border-0"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                      event.success ? 'bg-emerald-400' : 'bg-red-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-white/80 truncate">{describeAuthEvent(event)}</p>
                    <p className="text-[11px] text-white/35 truncate">
                      {event.device}
                      {event.ip ? ` · ${event.ip}` : ''}
                    </p>
                  </div>
                  <span className="text-[11px] text-white/30 flex-shrink-0 tabular-nums">
                    {formatDateTime(event.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {error && (
            <p role="alert" className="mt-2 text-xs text-red-400">
              {error}
            </p>
          )}

          {notice && (
            <p role="status" className="mt-2 text-xs text-emerald-400">
              {notice}
            </p>
          )}
        </div>

        <div className="pt-4 border-t border-white/10">
          <h3 className="text-sm font-medium text-white/70 mb-1">Двухфакторная аутентификация</h3>
          <p className="text-xs text-white/35">
            Дополнительная защита при входе: кроме пароля понадобится код из
            приложения-аутентификатора. Пока недоступна — включим в следующем
            обновлении.
          </p>
        </div>
      </div>
    </section>
  )
}
