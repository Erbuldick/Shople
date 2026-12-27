'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { isAllowedAvatarType, resizeAvatar } from '@/lib/avatar'
import { MAX_AVATAR_SIZE_MB } from '@/lib/constants'

interface AvatarUploaderProps {
  /** Текущий аватар (убличный URL) или null. */
  initialAvatarUrl: string | null
  displayName: string
}

type Status = 'idle' | 'preparing' | 'uploading' | 'removing'

/**
 * Загрузка аватара профиля.
 *
 * Файл не отправляется «как есть»: браузер режет его в квадрат 512×512 и
 * кодирует JPEG. Так в Storage не попадают 10-мегабайтные фото с телефона,
 * а навигация не тянет лишние килобайты.
 */
export default function AvatarUploader({ initialAvatarUrl, displayName }: AvatarUploaderProps) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)

  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Ответ сервера мог обновить аватар в другом месте — держим состояние свежим
  useEffect(() => {
    setAvatarUrl(initialAvatarUrl)
  }, [initialAvatarUrl])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(timer)
  }, [notice])

  const handlePick = useCallback(async (file: File | null | undefined) => {
    if (!file) return

    setError(null)

    if (!isAllowedAvatarType(file.type)) {
      setError('Подойдёт JPEG, PNG или WebP')
      return
    }

    setStatus('preparing')
    const prepared = await resizeAvatar(file)

    if (!prepared) {
      setStatus('idle')
      setError('Не удалось обработать изображение. Попробуйте другой файл')
      return
    }

    setStatus('uploading')

    try {
      const formData = new FormData()
      formData.append('avatar', new File([prepared], 'avatar.jpg', { type: 'image/jpeg' }))

      const res = await fetch('/api/profile/avatar', { method: 'POST', body: formData })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        setError(data.error || 'Не удалось загрузить фото')
        return
      }

      setAvatarUrl(data.avatarUrl ?? null)
      setNotice('Фото обновлено')
      router.refresh()
    } catch {
      setError('Ошибка сети')
    } finally {
      setStatus('idle')
      if (inputRef.current) inputRef.current.value = ''
    }
  }, [router])

  const handleRemove = useCallback(async () => {
    setError(null)
    setStatus('removing')

    try {
      const res = await fetch('/api/profile/avatar', { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error || 'Не удалось удалить фото')
        return
      }

      setAvatarUrl(null)
      setNotice('Фото удалено')
      router.refresh()
    } catch {
      setError('Ошибка сети')
    } finally {
      setStatus('idle')
    }
  }, [router])

  const busy = status !== 'idle'
  const letter = displayName.trim()[0]?.toUpperCase() || 'U'

  return (
    <div className="flex items-start gap-5" data-testid="avatar-uploader">
      <div className="relative w-24 h-24 flex-shrink-0">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt={`Аватар ${displayName}`}
            width={96}
            height={96}
            className="w-24 h-24 rounded-full object-cover bg-white/5"
          />
        ) : (
          <div
            aria-hidden="true"
            className="w-24 h-24 rounded-full bg-[var(--accent)]/20 flex items-center justify-center text-[var(--accent)] text-3xl font-bold"
          >
            {letter}
          </div>
        )}
        {(status === 'preparing' || status === 'uploading') && (
          <div className="absolute inset-0 rounded-full bg-black/60 flex items-center justify-center">
            <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            <span className="sr-only">Загрузка фото…</span>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm text-white/70 mb-1">Фото профиля</p>
        <p className="text-xs text-white/35 mb-3">
          JPEG, PNG или WebP. Картинка обрежется в квадрат и ужмётся до 512×512
          (до {MAX_AVATAR_SIZE_MB} МБ после обработки).
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            id="avatar-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => void handlePick(e.target.files?.[0])}
            disabled={busy}
          />
          <label
            htmlFor="avatar-input"
            className={`px-4 py-2 rounded-xl bg-white/10 text-white/85 text-sm font-medium cursor-pointer hover:bg-white/20 transition-colors ${
              busy ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            {status === 'uploading' ? 'Загружаем…' : 'Загрузить фото'}
          </label>

          {avatarUrl && (
            <button
              type="button"
              onClick={() => void handleRemove()}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-red-400 text-sm hover:bg-red-500/10 transition-colors disabled:opacity-50"
            >
              {status === 'removing' ? 'Удаляем…' : 'Удалить'}
            </button>
          )}
        </div>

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
    </div>
  )
}
