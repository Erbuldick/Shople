'use client'

import { useEffect, useRef, useState } from 'react'
import { MIN_REPORT_REASON_LENGTH } from '@/lib/constants'

interface ReportModalProps {
  open: boolean
  videoId: string
  onClose: () => void
}

/**
 * Модалка жалобы на видео.
 *
 * Раньше состояние не сбрасывалось между открытиями: после одной успешной
 * жалобы экран «Жалоба отправлена» показывался при каждом следующем открытии,
 * а закрыть его было нечем — ни кнопки, ни Escape, ни клика по фону.
 * Один экземпляр живёт в ленте, поэтому это блокировало интерфейс до перезагрузки.
 */
export default function ReportModal({ open, videoId, onClose }: ReportModalProps) {
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<'idle' | 'success' | 'error'>('idle')
  const [errorText, setErrorText] = useState<string | null>(null)

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  // Каждое открытие — чистое состояние
  useEffect(() => {
    if (!open) return
    setReason('')
    setResult('idle')
    setErrorText(null)
    setSending(false)
  }, [open, videoId])

  useEffect(() => () => clearCloseTimer(), [])

  // Escape закрывает в любом состоянии
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleSubmit = async () => {
    if (reason.trim().length < MIN_REPORT_REASON_LENGTH) return
    setSending(true)
    setResult('idle')
    setErrorText(null)

    try {
      const res = await fetch(`/api/videos/${videoId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      })

      if (res.ok) {
        setResult('success')
        closeTimerRef.current = setTimeout(() => {
          onClose()
        }, 2000)
      } else {
        const data = await res.json().catch(() => ({}))
        if (res.status === 409) {
          setErrorText('Вы уже жаловались на это видео')
        } else if (res.status === 403) {
          setErrorText('Нельзя жаловаться на своё видео')
        } else if (res.status === 401) {
          window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
          return
        } else {
          setErrorText(data.error || 'Не удалось отправить жалобу')
        }
        setResult('error')
      }
    } catch {
      setErrorText('Ошибка сети')
      setResult('error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      data-testid="report-modal"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center"
      onClick={() => {
        if (!sending) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Жалоба на видео"
        className="bg-[#222] rounded-3xl border border-white/10 shadow-2xl p-6 max-w-sm mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        {result === 'success' ? (
          <div className="text-center space-y-3">
            <div className="text-4xl">✅</div>
            <p className="text-white font-medium">Жалоба отправлена</p>
            <p className="text-white/50 text-xs">Спасибо, мы проверим видео</p>
            <button
              onClick={() => {
                clearCloseTimer()
                onClose()
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition-colors text-sm"
            >
              Закрыть
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <h3 className="text-lg text-white font-semibold">Пожаловаться на видео</h3>

            <label htmlFor="report-reason" className="sr-only">
              Причина жалобы
            </label>
            <textarea
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-white/5 text-white rounded-xl p-3 resize-none"
              rows={4}
              maxLength={1000}
              placeholder={`Опишите проблему (минимум ${MIN_REPORT_REASON_LENGTH} символов)`}
              disabled={sending}
            />

            {errorText && (
              <p role="alert" className="text-xs text-red-400 bg-red-500/10 rounded-lg px-3 py-2">
                {errorText}
              </p>
            )}

            <div className="flex items-center gap-2 justify-end">
              <button
                onClick={onClose}
                disabled={sending}
                className="px-4 py-2 rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition-colors text-sm disabled:opacity-50"
              >
                Отмена
              </button>
              <button
                data-testid="report-submit"
                onClick={() => void handleSubmit()}
                disabled={sending || reason.trim().length < MIN_REPORT_REASON_LENGTH}
                className="px-4 py-2 rounded-xl bg-red-500 text-white font-medium hover:bg-red-600 transition-colors text-sm disabled:opacity-50"
              >
                {sending ? 'Отправка…' : 'Пожаловаться'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
