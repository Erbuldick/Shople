'use client'

import { useEffect } from 'react'
import HlsPlayer from '@/components/player/HlsPlayer'

interface VideoPreviewModalProps {
  open: boolean
  onClose: () => void
  title: string
  hlsUrl: string | null
  thumbnailUrl?: string | null
  statusLabel?: string
  viewCount?: number
}

export default function VideoPreviewModal({
  open,
  onClose,
  title,
  hlsUrl,
  statusLabel,
  viewCount,
}: VideoPreviewModalProps) {
  // Закрытие по Escape + блокировка скролла фона
  useEffect(() => {
    if (!open) return

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Кнопка закрытия */}
        <button
          onClick={onClose}
          className="absolute -top-10 right-0 w-9 h-9 rounded-full bg-white/10 text-white/70 hover:bg-white/20 hover:text-white transition-colors flex items-center justify-center"
          aria-label="Закрыть"
        >
          ✕
        </button>

        {/* Плеер 9/16 */}
        <div
          className="relative w-full rounded-2xl overflow-hidden bg-black"
          style={{ aspectRatio: '9 / 16' }}
        >
          {hlsUrl ? (
            <HlsPlayer hlsUrl={hlsUrl} isActive autoPlay />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/30">
              <span className="text-4xl">🎬</span>
              <span className="text-sm">Видео недоступно</span>
            </div>
          )}
        </div>

        {/* Метаданные */}
        <div className="mt-3 bg-[#222] rounded-2xl p-4">
          <h3 className="text-white font-medium text-sm line-clamp-2">{title}</h3>
          <div className="mt-1 flex items-center gap-3 text-xs text-white/40">
            {statusLabel && <span>{statusLabel}</span>}
            {typeof viewCount === 'number' && (
              <span>{viewCount.toLocaleString('ru-RU')} просмотров</span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
