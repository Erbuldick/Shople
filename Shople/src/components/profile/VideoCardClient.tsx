'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import VideoPreviewModal from './VideoPreviewModal'
import VideoEditModal from './VideoEditModal'
import VideoThumb from './VideoThumb'
import { categoryLabel } from '@/lib/categories'
import type { MyVideo } from '@/lib/api/creator'

const statusConfig = {
  published: {
    label: 'Опубликовано',
    cls: 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25',
    dot: 'bg-white',
  },
  draft: {
    label: 'Черновик',
    cls: 'bg-amber-500 text-black shadow-lg shadow-amber-500/25',
    dot: 'bg-black',
  },
  processing: {
    label: 'Обработка',
    cls: 'bg-blue-500 text-white shadow-lg shadow-blue-500/25',
    dot: 'bg-white',
  },
  rejected: {
    label: 'Отклонено',
    cls: 'bg-red-500 text-white shadow-lg shadow-red-500/25',
    dot: 'bg-white',
  },
} as const

export default function VideoCardClient({ video }: { video: MyVideo }) {
  const router = useRouter()
  const cfg = statusConfig[video.status] ?? statusConfig.draft

  const [previewOpen, setPreviewOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handlePublish = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/videos/${video.id}/publish`, { method: 'POST' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error || 'Не удалось опубликовать')
        return
      }
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка сети')
    } finally {
      setBusy(false)
    }
  }

  const handleUnpublish = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/videos/${video.id}/reject`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error || 'Не удалось отозвать')
        return
      }
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка сети')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/videos/${video.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error || 'Не удалось удалить')
        return
      }
      setConfirmDelete(false)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка сети')
    } finally {
      setBusy(false)
    }
  }

  const category = categoryLabel(video.category)

  return (
    <>
      <div
        className="relative rounded-3xl overflow-hidden group"
        style={{ aspectRatio: '9 / 16' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* Превью 9/16 — на весь кадр */}
        <VideoThumb
          src={video.hls_url}
          poster={video.thumbnail_url}
          title={video.title}
          playing={hovered}
        />

        {/* Клик по кадру открывает превью (кнопки поверх перехватывают клик) */}
        <button
          onClick={() => setPreviewOpen(true)}
          className="absolute inset-0 z-0"
          aria-label={`Смотреть «${video.title}»`}
        />

        {/* Верхнее затемнение — под статус и просмотры */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/85 to-transparent z-10" />

        <span
          className={`absolute top-2 left-2 z-10 text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5 ${cfg.cls}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
          {cfg.label}
        </span>

        <span className="absolute top-2 right-2 z-10 text-[11px] text-white/90 bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-full">
          {video.view_count.toLocaleString('ru-RU')} 👁
        </span>

        {video.rejection_reason && (
          <div className="absolute top-10 inset-x-2 z-10 text-[10px] text-red-300 bg-red-500/15 backdrop-blur-sm px-2 py-1 rounded-lg line-clamp-3 overflow-hidden">
            {video.rejection_reason}
          </div>
        )}

        {/* Нижнее затемнение — под текстом и кнопками */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/95 via-black/70 to-transparent z-10" />

        {/* Инфо и действия поверх видео */}
        <div className="absolute inset-x-0 bottom-0 z-20 p-2.5">
          <h3 className="text-white text-sm font-medium line-clamp-2 leading-snug">
            {video.title}
          </h3>

          <div className="flex items-center gap-1.5 text-xs text-white/65 mt-0.5">
            <span>
              {new Intl.DateTimeFormat('ru-RU', {
                day: 'numeric',
                month: 'short',
              }).format(new Date(video.created_at))}
            </span>
            {category && (
              <>
                <span className="text-white/30">·</span>
                <span className="truncate">{category}</span>
              </>
            )}
          </div>

          {error && (
            <p className="mt-1.5 text-[10px] text-red-300 bg-red-500/25 rounded-lg px-2 py-1">{error}</p>
          )}

          {confirmDelete ? (
            <div className="flex items-center gap-1.5 mt-2">
              <span className="text-[11px] text-white/70 flex-1">Удалить?</span>
              <button
                onClick={handleDelete}
                disabled={busy}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-red-500 text-white font-medium hover:bg-red-600 transition-colors disabled:opacity-50"
              >
                Да
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-white/15 text-white/80 hover:bg-white/25 transition-colors"
              >
                Нет
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 mt-2">
              {video.status === 'draft' && (
                <button
                  onClick={handlePublish}
                  disabled={busy}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-emerald-500 text-white font-medium hover:bg-emerald-600 transition-colors disabled:opacity-50"
                >
                  Опубликовать
                </button>
              )}
              {video.status === 'published' && (
                <button
                  onClick={handleUnpublish}
                  disabled={busy}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-amber-500/25 text-amber-200 font-medium hover:bg-amber-500/40 transition-colors disabled:opacity-50"
                >
                  Отозвать
                </button>
              )}
              {video.status === 'rejected' && (
                <button
                  onClick={handlePublish}
                  disabled={busy}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-emerald-500 text-white font-medium hover:bg-emerald-600 transition-colors disabled:opacity-50"
                >
                  Опубликовать снова
                </button>
              )}
              <button
                onClick={() => setEditOpen(true)}
                disabled={busy}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-white/15 text-white/90 font-medium hover:bg-white/25 transition-colors disabled:opacity-50"
              >
                Изменить
              </button>
              <button
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-red-500/25 text-red-200 font-medium hover:bg-red-500/40 transition-colors disabled:opacity-50 ml-auto"
              >
                Удалить
              </button>
            </div>
          )}
        </div>
      </div>

      <VideoPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={video.title}
        hlsUrl={video.hls_url}
        statusLabel={cfg.label}
        viewCount={video.view_count}
      />

      <VideoEditModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        videoId={video.id}
        initialTitle={video.title}
        initialDescription={video.description}
        initialCategory={video.category}
        onSaved={() => router.refresh()}
      />
    </>
  )
}
