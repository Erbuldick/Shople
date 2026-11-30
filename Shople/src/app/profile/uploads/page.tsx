'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { VIDEO_CATEGORIES } from '@/lib/categories'
import Select from '@/components/ui/Select'
import { detectMarketplace, marketplaceLabel } from '@/lib/marketplace'
import { MAX_PRODUCT_TITLE_LENGTH, isAllowedImageUrl } from '@/lib/product-input'
import { isAllowedProductUrl } from '@/lib/url-guard'
import { capturePoster } from '@/lib/poster'
import { MAX_PRODUCTS_PER_MARKETPLACE, MAX_PRODUCTS_PER_VIDEO, MAX_VIDEO_SIZE_BYTES, MAX_VIDEO_SIZE_MB } from '@/lib/constants'

interface UploadResponse {
  success?: boolean
  videoId?: string
  video?: {
    id: string
    title: string
    status: string
    hls_url: string
  }
  productsLinked?: number
  productsUpdated?: number
  error?: string
}

type Marketplace = 'wb' | 'ozon' | 'yandex' | 'kaspi'

/** Обложка: кадр из видео, снятый в браузере до отправки. */
interface PosterState {
  status: 'idle' | 'capturing' | 'ready' | 'failed'
  blob: Blob | null
  previewUrl: string | null
}

/** Черновик товара: ссылка + необязательное название, цена и фото. */
interface ProductDraft {
  url: string
  title: string
  price: string
  imageUrl: string
  /** Раскрыты ли дополнительные поля */
  open: boolean
}

function emptyProduct(open = false): ProductDraft {
  return { url: '', title: '', price: '', imageUrl: '', open }
}

// Лимиты — из общего модуля: раньше интерфейс обещал 500 МБ, а сервер резал на 100 МБ
const MAX_SIZE = MAX_VIDEO_SIZE_BYTES
/**
 * Сколько полей показываем в форме загрузки. Лимит — 5 товаров на маркетплейс,
 * а маркетплейсов бывает несколько, поэтому форма даёт до 25 строк, а сервер
 * режет по правилу «5 на маркетплейс».
 */
const MAX_PRODUCTS = MAX_PRODUCTS_PER_VIDEO

export default function UploadPage() {
  const [dragging, setDragging] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [description, setDescription] = useState('')
  const [products, setProducts] = useState<ProductDraft[]>([emptyProduct()])
  const [category, setCategory] = useState('')
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [success, setSuccess] = useState(false)
  const [videoData, setVideoData] = useState<UploadResponse['video'] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const xhrRef = useRef<XMLHttpRequest | null>(null)

  /** Обложка: кадр из выбранного файла, снятый в браузере. */
  const [poster, setPoster] = useState<PosterState>({ status: 'idle', blob: null, previewUrl: null })

  // Уход со страницы отменяет загрузку: XHR держал бы соединение и дёргал
  // setState уже размонтированного компонента
  useEffect(
    () => () => {
      xhrRef.current?.abort()
      xhrRef.current = null
    },
    []
  )

  // Кадр снимается сразу после выбора файла: к моменту «Загрузить»
  // обложка обычно готова, а неудача не мешает загрузке
  useEffect(() => {
    if (!file) {
      setPoster({ status: 'idle', blob: null, previewUrl: null })
      return
    }

    let cancelled = false
    let createdUrl: string | null = null

    setPoster({ status: 'capturing', blob: null, previewUrl: null })

    void capturePoster(file).then((blob) => {
      if (cancelled) return
      if (!blob) {
        setPoster({ status: 'failed', blob: null, previewUrl: null })
        return
      }

      createdUrl = URL.createObjectURL(blob)
      setPoster({ status: 'ready', blob, previewUrl: createdUrl })
    })

    return () => {
      cancelled = true
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [file])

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
      return `Файл слишком большой. Максимум: ${MAX_VIDEO_SIZE_MB} МБ. Размер: ${(f.size / 1024 / 1024).toFixed(0)} МБ`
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

  const updateProduct = useCallback((index: number, patch: Partial<ProductDraft>) => {
    setProducts((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }, [])

  const removeProduct = useCallback((index: number) => {
    setProducts((prev) => (prev.length === 1 ? [emptyProduct()] : prev.filter((_, i) => i !== index)))
  }, [])

  const addProduct = useCallback(() => {
    setProducts((prev) => (prev.length >= MAX_PRODUCTS ? prev : [...prev, emptyProduct()]))
  }, [])

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()

    if (!file) {
      setError('Пожалуйста, выберите видеофайл')
      return
    }
    if (!description.trim()) {
      setError('Добавьте описание видео')
      return
    }

    // Ссылки отправляем в исходном порядке, а данные товара — отдельным
    // массивом с тем же индексом: сервер отбрасывает ссылки не с доменов
    // маркетплейсов, поэтому выравнивание по позиции обязательно
    const filledProducts = products
      .map((item) => ({ ...item, url: item.url.trim() }))
      .filter((item) => item.url.length > 0)

    const invalidImage = filledProducts.find(
      (item) => item.imageUrl.trim() && !isAllowedImageUrl(item.imageUrl.trim())
    )
    if (invalidImage) {
      setError('Ссылка на фото товара должна начинаться с https://')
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
      // Обложка необязательна: без неё видео всё равно загрузится
      if (poster.status === 'ready' && poster.blob) {
        formData.append(
          'poster',
          new File([poster.blob], 'poster.jpg', { type: 'image/jpeg' })
        )
      }
      // Название видео берётся из описания на сервере — поле «Название» убрано
      if (description.trim()) formData.append('description', description.trim())

      filledProducts.slice(0, MAX_PRODUCTS).forEach((item) => formData.append('productUrl', item.url))

      const meta = filledProducts
        .slice(0, MAX_PRODUCTS)
        .map((item, index) => ({
          index,
          title: item.title.trim(),
          price: item.price.trim(),
          imageUrl: item.imageUrl.trim(),
        }))
        .filter((item) => item.title || item.price || item.imageUrl)

      if (meta.length > 0) formData.append('productMeta', JSON.stringify(meta))

      if (category) formData.append('category', category)

      // Реальный прогресс через XHR
      const xhr = new XMLHttpRequest()
      xhrRef.current = xhr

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

      // Ответ может быть не JSON (например, HTML-страница ошибки прокси)
      let data: UploadResponse
      try {
        data = JSON.parse(xhr.responseText) as UploadResponse
      } catch {
        setError('Сервер вернул некорректный ответ. Попробуйте ещё раз.')
        setUploading(false)
        return
      }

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
  }, [file, description, products, category, poster])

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

                {/* Обложка из первого кадра: видно до загрузки, что уйдёт в ленту */}
                <div className="mt-4 flex items-center gap-3" data-testid="poster-block">
                  {poster.status === 'ready' && poster.previewUrl ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={poster.previewUrl}
                        alt="Обложка видео"
                        className="h-24 rounded-xl object-cover"
                        style={{ aspectRatio: '9 / 16' }}
                      />
                      <p className="text-xs text-white/40 max-w-[200px]">
                        Обложка из кадра видео — её увидят зрители до начала
                        воспроизведения
                      </p>
                    </>
                  ) : poster.status === 'capturing' ? (
                    <p className="text-xs text-white/35">Готовим обложку…</p>
                  ) : poster.status === 'failed' ? (
                    <p className="text-xs text-white/35">
                      Обложку сделать не удалось — видео загрузится без неё
                    </p>
                  ) : null}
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
                    <p className="text-sm text-white/30">
                      MP4, MOV, WEBM • до {MAX_VIDEO_SIZE_MB} МБ
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="fade-divider" />

          {/* Описание — обязательно; название формируется из него на сервере */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-white/50 mb-2">
              Описание <span className="text-red-400">*</span>
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="fade-input w-full resize-none"
              rows={3}
              maxLength={2000}
              placeholder="Опишите видео (этот текст будет названием видео)"
              disabled={uploading}
            />
          </div>

          {/* Ссылки на товары (до 5) + необязательные данные для карточки */}
          <div>
            <label className="block text-sm font-medium text-white/50 mb-2">
              Товары в видео{' '}
              <span className="text-white/30">
                (до {MAX_PRODUCTS_PER_MARKETPLACE} на маркетплейс)
              </span>
            </label>

            <div className="space-y-3">
              {products.map((item, index) => (
                <div key={index} className="rounded-2xl bg-white/[0.03] p-3 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={item.url}
                      onChange={(e) => updateProduct(index, { url: e.target.value })}
                      className="fade-input flex-1"
                      placeholder={
                        index === 0
                          ? 'https://www.wildberries.ru/catalog/...'
                          : 'Ещё один товар…'
                      }
                      disabled={uploading}
                      aria-label={`Ссылка на товар ${index + 1}`}
                    />
                    {/* Маркетплейс определяется по домену ссылки — показываем,
                        чтобы автор знал, в какое облачко попадёт карточка */}
                    {isAllowedProductUrl(item.url) && (
                      <p className="text-[11px] text-white/35 -mt-1">
                        {marketplaceLabel(detectMarketplace(item.url))} — определён по ссылке
                      </p>
                    )}
                    {products.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeProduct(index)}
                        disabled={uploading}
                        className="px-3 rounded-xl text-white/30 hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-40"
                        aria-label={`Удалить товар ${index + 1}`}
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => updateProduct(index, { open: !item.open })}
                    disabled={uploading}
                    className="text-xs text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors disabled:opacity-40"
                    aria-expanded={item.open}
                  >
                    {item.open ? 'Скрыть название и цену' : 'Добавить название и цену'}
                  </button>

                  {item.open && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updateProduct(index, { title: e.target.value })}
                        className="fade-input"
                        placeholder="Название товара"
                        maxLength={MAX_PRODUCT_TITLE_LENGTH}
                        disabled={uploading}
                        aria-label={`Название товара ${index + 1}`}
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        value={item.price}
                        onChange={(e) => updateProduct(index, { price: e.target.value })}
                        className="fade-input"
                        placeholder="Цена, например 2 990"
                        disabled={uploading}
                        aria-label={`Цена товара ${index + 1}`}
                      />
                      <input
                        type="url"
                        value={item.imageUrl}
                        onChange={(e) => updateProduct(index, { imageUrl: e.target.value })}
                        className="fade-input sm:col-span-2"
                        placeholder="Ссылка на фото (https://…)"
                        disabled={uploading}
                        aria-label={`Фото товара ${index + 1}`}
                      />
                    </div>
                  )}

                  {item.url.trim() && !item.title.trim() && !item.open && (
                    <p className="text-xs text-white/30">
                      Без названия карточка будет выглядеть как «Товар{' '}
                      {marketplaceLabel(detectMarketplace(item.url))}»
                    </p>
                  )}
                </div>
              ))}
            </div>

            {products.length < MAX_PRODUCTS && (
              <button
                type="button"
                onClick={addProduct}
                disabled={uploading}
                className="mt-3 text-sm text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors disabled:opacity-40"
              >
                + Добавить товар
              </button>
            )}

            <p className="mt-1.5 text-xs text-white/30">
              Ссылка автоматически определяет маркетплейс: WB, Ozon, Яндекс Маркет, Kaspi.
              Название, цена и фото необязательны, но без них карточка выглядит пустой.
            </p>
          </div>

          {/* Категория */}
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-white/50 mb-2">
              Категория
            </label>
            <Select
              id="category"
              value={category}
              onChange={setCategory}
              options={[
                { value: '', label: 'Без категории' },
                ...VIDEO_CATEGORIES.map((c) => ({ value: c.id, label: c.label })),
              ]}
              disabled={uploading}
              placeholder="Без категории"
              ariaLabel="Выбор категории видео"
            />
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
              disabled={!file || !description.trim()}
            >
              Загрузить
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
