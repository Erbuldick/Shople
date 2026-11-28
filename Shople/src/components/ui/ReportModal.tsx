'use client'

import { useState } from 'react'

interface ReportModalProps {
  open: boolean
  videoId: string
  onClose: () => void
}

export default function ReportModal({ open, videoId, onClose }: ReportModalProps) {
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<'idle' | 'success' | 'error'>('idle')
  const [errorText, setErrorText] = useState<string | null>(null)

  if (!open) return null

  const handleSubmit = async () => {
    if (reason.trim().length < 10) return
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
        setTimeout(() => {
          setReason('')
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
    >
      <div className="bg-[#222] rounded-3xl border border-white/10 shadow-2xl p-6 max-w-sm mx-4">
        {result === 'success' ? (
          <div className="text-center space-y-3">
            <div className="text-4xl">✅</div>
            <p className="text-white font-medium">Жалоба отправлена</p>
            <p className="text-white/50 text-xs">Спасибо, мы проверим видео</p>
          </div>
        ) : (
          <div className="space-y-4">
            <h3 className="text-lg text-white font-semibold">Пожаловаться на видео</h3>

            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-white/5 text-white rounded-xl p-3 resize-none"
              rows={4}
              maxLength={1000}
              placeholder="Опишите проблему (минимум 10 символов)"
              disabled={sending}
            />

            {errorText && (
              <p className="text-xs text-red-400 bg-red-500/10 rounded-lg px-3 py-2">{errorText}</p>
            )}

            <div className="flex items-center gap-2 justify-end">
              <button
                onClick={() => { setReason(''); onClose() }}
                disabled={sending}
                className="px-4 py-2 rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition-colors text-sm disabled:opacity-50"
              >
                Отмена
              </button>
              <button
                data-testid="report-submit"
                onClick={handleSubmit}
                disabled={sending || reason.trim().length < 10}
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