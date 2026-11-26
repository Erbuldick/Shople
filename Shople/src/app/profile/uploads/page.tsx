'use client'

import { useState, useCallback, useRef } from 'react'
import { VIDEO_CATEGORIES } from '@/lib/categories'

interface UploadResponse {
  success?: boolean
  videoId?: string
  video?: {
    id: string
    title: string
    status: string
    hls_url: string
  }
  error?: string
}

type Marketplace = 'wb' | 'ozon' | 'yandex' | 'kaspi'

// Лимит файла — константа модуля (не пересоздаётся и не требует зависимостей в useCallback)
const MAX_SIZE = 100 * 1024 * 1024
// Сколько товаров можно привязать к одному видео
const MAX_PRODUCTS = 5

const MARKETPLACES: Record<Marketplace, { name: string; color: string }> = {
  wb: { name: 'Wildberries', color: 'bg-purple-600' },
  ozon: { name: 'Ozon', color: 'bg-blue-600' },
  yandex: { name: 'Яндекс Маркет', color: 'bg-yellow-600' },
  kaspi: { name: 'Kaspi', color: 'bg-red-600' },
}

export default function UploadPage() {
  const [dragging, setDragging] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [productLinks, setProductLinks] = useState<string[]>([''])
  const [category, setCategory] = useState('')
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [success, setSuccess] = useState(false)
  const [videoData, setVideoData] = useState<UploadResponse['video'] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(false)
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const validateFile = useCallback((f: File): string | null => {
    if (!f.type.startsWith('video/')) {
      return 'Пожалуйста, выберите видеофайл'
    }
    if (f.size > MAX_SIZE) {
      return `Файл слишком большой. Максимум: 500 МБ. Размер: ${(f.size / 1024 / 1024).toFixed(0)} МБ`
    }
    return null
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(false)

    const files = e.dataTransfer.files
    if (files && files.length > 0) {
      const err = validateFile(files[0])
      if (err) {
        setError(err)
        return
      }
      setError(null)
      setFile(files[0])
      setSuccess(false)
    }
  }, [validateFile])

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      const err = validateFile(files[0])
      if (err) {
        setError(err)
        return
      }
      setError(null)
      setFile(files[0])
      setSuccess(false)
    }
  }, [validateFile])

  const removeFile = useCallback(() => {
    setFile(null)
    setError(null)
    setSuccess(false)
    setVideoData(null)
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }, [])

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()

    if (!file) {
      setError('Пожалуйста, выберите видеофайл')
      return
    }
    if (!title.trim()) {
      setError('Пожалуйста, введите название видео')
      return
    }

    setError(null)
    setUploading(true)
    setProgress(0)
    setSuccess(false)
    setVideoData(null)

    try {
      const formData = new FormData()
      formData.append('video', file)
      formData.append('title', title.trim())
      if (description.trim()) formData.append('description', description.trim())
      // До 5 товаров: повторяющийся ключ productUrl читается на сервере через getAll
      productLinks
        .map((link) => link.trim())
        .filter((link) => link.length > 0)
        .slice(0, MAX_PRODUCTS)
        .forEach((link) => formData.append('productUrl', link))
      if (category) formData.append('category', category)

      // Реальный прогресс через XHR
      const xhr = new XMLHttpRequest()

      await new Promise<void>((resolve, reject) => {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            setProgress(Math.round((e.loaded / e.total) * 100))
          }
        }

        xhr.onload = () => {
          setProgress(100)
          resolve()
        }

        xhr.onerror = () => reject(new Error('Ошибка сети'))
        xhr.onabort = () => reject(new Error('Загрузка отменена'))

        xhr.open('POST', '/api/upload')
        xhr.send(formData)
      })

      const data: UploadResponse = JSON.parse(xhr.responseText)

      if (xhr.status !== 200 || data.error) {
        setError(data.error || 'Ошибка загрузки')
        setUploading(false)
        return
      }

      setUploading(false)
      setSuccess(true)
      setVideoData(data.video || null)
    } catch (err: any) {
      setError(err.message || 'Ошибка загрузки. Попробуйте ещё раз.')
      setUploading(false)
      setProgress(0)
    }
  }, [file, title, description, productLinks, category])

  const formatFileSize = (bytes: number): string => {
    return `${(bytes / 1024 / 1024).toFixed(1)} МБ`
  }

  const isOwnVideo = videoData && success
  const statusText = isOwnVideo ? (
    videoData.status === 'published' ? (
      <span className="text-green-400">✅ Опубликован</span>
    ) : videoData.status === 'draft' ? (
      <span className="text-amber-400">⏳ Черновик</span>
    ) : (
      <span className="text-blue-400">⚙️ Обработка</span>
    )
  ) : null

  return (
    <div className="p-8 max-w-2xl mx-auto min-h-screen">
      {/* Заголовок */}
      <div className="mb-10 fade-up">
        <h1 className="text-4xl text-white mb-2">Загрузить видео</h1>
        <p className="text-white/50">Добавьте новое видео на маркетплейс</p>
      </div>

      {/* Ошибка */}
      {error && (
        <div className="mb-6 bg-red-500/10 border border-red-500/20 rounded-2xl p-4 text-sm text-red-400 fade-up">
          {error}
        </div>
      )}

      {/* Успех */}
      {success && (
        <div className="mb-6 bg-green-500/10 border border-green-500/20 rounded-2xl p-4 text-sm text-green-400 fade-up">
          <div className="flex items-center gap-3">
            <span>✅</span>
            <div>
              <p className="font-medium">Видео загружено!</p>
              {isOwnVideo && (
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-white/40 text-sm">Статус:</span>
                  {statusText}
                </div>
              )}
              {isOwnVideo && videoData.status !== 'published' && (
                <p className="text-xs text-white/30 mt-1">
                  Видео в черновиках. Опубликуйте в Мои видео
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Форма */}
      <form onSubmit={handleSubmit}>
        <div className="fade-card p-6 space-y-6">
          {/* Drag & Drop зона */}
          <div>
            <label className="block text-sm font-medium text-white/50 mb-2">
              Видеофайл <span className="text-red-400">*</span>
            </label>

            {file ? (
              <div className="relative border-2 border-dashed border-green-500/50 rounded-2xl p-5 bg-green-500/5">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-green-500/20 flex items-center justify-center text-2xl">
                    🎬
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-medium truncate">{file.name}</p>
                    <p className="text-sm text-white/40">{formatFileSize(file.size)}</p>
                  </div>
                  {!uploading && (
                    <button
                      type="button"
                      onClick={removeFile}
                      className="text-sm text-white/40 hover:text-red-400 transition-colors px-3 py-1"
                    >
                      Удалить
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={`
                  relative border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer
                  transition-all duration-200
                  ${dragging
                    ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                    : 'border-white/10 hover:border-white/20 hover:bg-white/[0.02]'
                  }
                  ${uploading ? 'pointer-events-none opacity-50' : ''}
                `}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept="video/*"
                  onChange={handleFileInput}
                  className="hidden"
                  disabled={uploading}
                />
                <div className="flex flex-col items-center gap-3">
                  <div className={`
                    w-14 h-14 rounded-full flex items-center justify-center text-3xl transition-colors
                    ${dragging ? 'bg-[var(--accent)]/20' : 'bg-white/5'}
                  `}>
                    📤
                  </div>
                  <div>
                    <p className="text-white font-medium mb-1">
                      {dragging ? 'Отпустите файл здесь' : 'Перетащите видео сюда или нажмите для выбора'}
                    </p>
                    <p className="text-sm text-white/30">MP4, Max 500MB</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="fade-divider" />

          {/* Название */}
          <div>
            <label htmlFor="title" className="block text-sm font-medium text-white/50 mb-2">
              Название <span className="text-red-400">*</span>
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="fade-input w-full"
              placeholder="Например: Обзор наушников Sony"
              disabled={uploading}
            />
          </div>

          {/* Описание */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-white/50 mb-2">
              Описание
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="fade-input w-full resize-none"
              rows={3}
              placeholder="Краткое описание видео..."
              disabled={uploading}
            />
          </div>

          {/* Ссылки на товары (до 5) */}
          <div>
            <label className="block text-sm font-medium text-white/50 mb-2">
              Товары в видео <span className="text-white/30">(до {MAX_PRODUCTS})</span>
            </label>

            <div className="space-y-2">
              {productLinks.map((link, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    type="url"
                    value={link}
                    onChange={(e) =>
                      setProductLinks((prev) =>
                        prev.map((v, i) => (i === index ? e.target.value : v))
                      )
                    }
                    className="fade-input flex-1"
                    placeholder={
                      index === 0
                        ? 'https://www.wildberries.ru/catalog/...'
                        : 'Ещё один товар…'
                    }
                    disabled={uploading}
                    aria-label={`Ссылка на товар ${index + 1}`}
                  />
                  {productLinks.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setProductLinks((prev) => prev.filter((_, i) => i !== index))
                      }
                      disabled={uploading}
                      className="px-3 rounded-xl text-white/30 hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-40"
                      aria-label={`Удалить товар ${index + 1}`}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            {productLinks.length < MAX_PRODUCTS && (
              <button
                type="button"
                onClick={() => setProductLinks((prev) => [...prev, ''])}
                disabled={uploading}
                className="mt-2 text-sm text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors disabled:opacity-40"
              >
                + Добавить товар
              </button>
            )}

            <p className="mt-1.5 text-xs text-white/30">
              Ссылка автоматически определяет маркетплейс: WB, Ozon, Яндекс Маркет, Kaspi
            </p>
          </div>

          {/* Категория */}
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-white/50 mb-2">
              Категория
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="fade-input w-full"
              disabled={uploading}
            >
              <option value="">Без категории</option>
              {VIDEO_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Кнопка отправки / Прогресс бар */}
          {uploading ? (
            <div className="space-y-3">
              <div className="w-full h-3 bg-white/5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[var(--accent)] to-blue-500 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(progress, 100)}%` }}
                />
              </div>
              <p className="text-center text-sm text-white/40">
                Загрузка... {Math.min(Math.round(progress), 100)}%
              </p>
            </div>
          ) : (
            <button
              type="submit"
              className="fade-button w-full disabled:opacity-50"
              disabled={!file || !title.trim()}
            >
              Загрузить
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
