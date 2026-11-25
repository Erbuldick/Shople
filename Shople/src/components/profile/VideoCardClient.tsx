'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import VideoPreviewModal from './VideoPreviewModal'
import VideoEditModal from './VideoEditModal'
import { categoryLabel } from '@/lib/categories'
import type { MyVideo } from '@/lib/api/creator'

const statusConfig = {
  published: {
    label: 'Опубликовано',
    cls: 'bg-emerald-500/15 text-emerald-400',
    dot: 'bg-emerald-400',
  },
  draft: {
    label: 'Черновик',
    cls: 'bg-amber-500/15 text-amber-400',
    dot: 'bg-amber-400',
  },
  processing: {
    label: 'Обработка',
    cls: 'bg-blue-500/15 text-blue-400',
    dot: 'bg-blue-400',
  },
  rejected: {
    label: 'Отклонено',
    cls: 'bg-red-500/15 text-red-400',
    dot: 'bg-red-400',
  },
} as const

export default function VideoCardClient({ video }: { video: MyVideo }) {
  const router = useRouter()
  const cfg = statusConfig[video.status] ?? statusConfig.draft

  const [previewOpen, setPreviewOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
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
      <div className="fade-card overflow-hidden group">
        {/* Превью 9/16 */}
        <button
          onClick={() => setPreviewOpen(true)}
          className="relative block w-full bg-[var(--surface-overlay)]"
          style={{ aspectRatio: '9 / 16' }}
          aria-label={`Смотреть «${video.title}»`}
        >
          {video.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={video.thumbnail_url}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[var(--accent)]/15 to-purple-500/15">
              <span className="text-4xl font-bold text-white/20">
                {video.title[0]?.toUpperCase() ?? '🎬'}
              </span>
            </span>
          )}

          {/* Статус */}
          <span
            className={`absolute top-2 left-2 text-[11px] font-medium px-2.5 py-1 rounded-full flex items-center gap-1.5 backdrop-blur-sm ${cfg.cls}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
            {cfg.label}
          </span>

          {/* Просмотры */}
          <span className="absolute bottom-2 right-2 text-[11px] text-white/80 bg-black/50 backdrop-blur-sm px-2 py-0.5 rounded-full">
            {video.view_count.toLocaleString('ru-RU')} 👁
          </span>

          {/* Hover-подсказка */}
          <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="w-12 h-12 rounded-full bg-white/15 backdrop-blur-sm flex items-center justify-center text-white">
              ▶
            </span>
          </span>
        </button>

        {/* Инфо и действия */}
        <div className="p-3">
          <h3 className="text-white/90 font-medium text-sm line-clamp-2 mb-1">
            {video.title}
          </h3>

          <div className="flex items-center gap-2 text-[11px] text-white/30 mb-3">
            <span>
              {new Intl.DateTimeFormat('ru-RU', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }).format(new Date(video.created_at))}
            </span>
            {category && (
              <>
                <span>·</span>
                <span>{category}</span>
              </>
            )}
          </div>

          {error && (
            <p className="mb-2 text-[11px] text-red-400 bg-red-500/10 rounded-lg p-2">{error}</p>
          )}

          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-white/50 flex-1">Удалить видео?</span>
              <button
                onClick={handleDelete}
                disabled={busy}
                className="text-[11px] px-2 py-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors disabled:opacity-50"
              >
                Да
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
                className="text-[11px] px-2 py-1 rounded-lg text-white/40 hover:text-white hover:bg-white/5 transition-colors"
              >
                Нет
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              {video.status === 'draft' && (
                <button
                  onClick={handlePublish}
                  disabled={busy}
                  className="text-[11px] px-2 py-1 rounded-lg text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
                >
                  Опубликовать
                </button>
              )}
              <button
                onClick={() => setEditOpen(true)}
                disabled={busy}
                className="text-[11px] px-2 py-1 rounded-lg text-white/40 hover:text-[var(--accent)] hover:bg-white/5 transition-colors disabled:opacity-50"
              >
                Редактировать
              </button>
              <button
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
                className="text-[11px] px-2 py-1 rounded-lg text-white/40 hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50 ml-auto"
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
