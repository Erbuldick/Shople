'use client'

import { useEffect, useState } from 'react'
import { VIDEO_CATEGORIES } from '@/lib/categories'
import Select from '@/components/ui/Select'
import ProductEditor from './ProductEditor'

interface VideoEditModalProps {
  open: boolean
  onClose: () => void
  videoId: string
  initialTitle: string
  initialDescription: string | null
  initialCategory: string | null
  onSaved: () => void
}

export default function VideoEditModal({
  open,
  onClose,
  videoId,
  initialTitle,
  initialDescription,
  initialCategory,
  onSaved,
}: VideoEditModalProps) {
  const [title, setTitle] = useState(initialTitle)
  const [description, setDescription] = useState(initialDescription ?? '')
  const [category, setCategory] = useState(initialCategory ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Синхронизация при открытии нового видео
  useEffect(() => {
    if (open) {
      setTitle(initialTitle)
      setDescription(initialDescription ?? '')
      setCategory(initialCategory ?? '')
      setError(null)
    }
  }, [open, initialTitle, initialDescription, initialCategory])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Название не может быть пустым')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const res = await fetch(`/api/videos/${videoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category: category || null,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Не удалось сохранить')
        return
      }

      onSaved()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка сети')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Редактирование видео"
      onClick={() => {
        // Клик по фону не должен терять данные, пока идёт сохранение
        if (!saving) onClose()
      }}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto scrollbar-hide bg-[#222] rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-white font-semibold text-lg mb-4">Редактировать видео</h2>

        <div className="space-y-4">
          <div>
            <label htmlFor="edit-title" className="block text-sm text-white/50 mb-1.5">
              Название
            </label>
            <input
              id="edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              className="fade-input w-full"
            />
          </div>

          <div>
            <label htmlFor="edit-desc" className="block text-sm text-white/50 mb-1.5">
              Описание
            </label>
            <textarea
              id="edit-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
              className="fade-input w-full resize-none"
            />
          </div>

          <div>
            <label htmlFor="edit-category" className="block text-sm text-white/50 mb-1.5">
              Категория
            </label>
            <Select
              id="edit-category"
              value={category}
              onChange={setCategory}
              options={[
                { value: '', label: 'Без категории' },
                ...VIDEO_CATEGORIES.map((c) => ({ value: c.id, label: c.label })),
              ]}
              disabled={saving}
              placeholder="Без категории"
              ariaLabel="Категория видео"
            />
          </div>

          <div className="pt-2 border-t border-white/10">
            {/* Без onChanged: правка товаров не меняет карточку видео, а полный
                router.refresh() перемонтировал редактор — нажатия стрелок и
                сохранения терялись в момент перерисовки */}
            <ProductEditor videoId={videoId} />
          </div>
        </div>

        {error && (
          <p className="mt-3 text-sm text-red-400 bg-red-500/10 rounded-xl p-3">{error}</p>
        )}

        <div className="mt-6 flex gap-3 justify-end">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-white/60 hover:text-white hover:bg-white/5 transition-colors text-sm"
          >
            Отмена
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-sm font-medium hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50"
          >
            {saving ? 'Сохранение…' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  )
}
