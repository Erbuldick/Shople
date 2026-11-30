'use client'

import { useCallback, useEffect, useState } from 'react'
import { MAX_PRODUCT_TITLE_LENGTH, isAllowedImageUrl } from '@/lib/product-input'
import { isAllowedAffiliateUrl } from '@/lib/url-guard'

export interface EditorProduct {
  id: string
  title: string
  price: number | null
  imageUrl: string | null
  displayTitle: string
  marketplaceLabel: string
  productId: string | null
  /** Партнёрская короткая ссылка (Mobzio), пустая строка — не задана. */
  affiliateUrl?: string
}

interface ProductEditorProps {
  videoId: string
  /** Вызывается после успешного сохранения/удаления — чтобы обновить страницу */
  onChanged?: () => void
}

interface RowState {
  title: string
  price: string
  imageUrl: string
  affiliateUrl: string
  saving: boolean
  saved: boolean
  confirmDelete: boolean
  error: string | null
}

/**
 * Редактор товаров видео: название, цена, фото и отвязка.
 *
 * Данные живут в связке `video_products`, поэтому одна и та же карточка
 * каталога может выглядеть по-разному в разных видео, а правка одного
 * автора не меняет чужие ролики.
 */
export default function ProductEditor({ videoId, onChanged }: ProductEditorProps) {
  const [products, setProducts] = useState<EditorProduct[] | null>(null)
  const [rows, setRows] = useState<Record<string, RowState>>({})
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      const res = await fetch(`/api/videos/${videoId}/products`)
      if (!res.ok) {
        if (res.status === 401 || res.status === 404) {
          setProducts([])
          setRows({})
          setStatus('ready')
          return
        }
        setStatus('error')
        return
      }

      const data = (await res.json()) as { products: EditorProduct[] }
      const list = data.products ?? []
      setProducts(list)
      setRows(
        Object.fromEntries(
          list.map((product) => [
            product.id,
            {
              title: product.title,
              price: product.price !== null ? String(product.price) : '',
              imageUrl: product.imageUrl ?? '',
              affiliateUrl: product.affiliateUrl ?? '',
              saving: false,
              saved: false,
              confirmDelete: false,
              error: null,
            },
          ])
        )
      )
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [videoId])

  useEffect(() => {
    void load()
  }, [load])

  const patchRow = useCallback((id: string, patch: Partial<RowState>) => {
    setRows((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], ...patch } } : prev))
  }, [])

  const handleSave = useCallback(
    async (product: EditorProduct) => {
      const row = rows[product.id]
      if (!row || row.saving) return

      if (row.imageUrl.trim() && !isAllowedImageUrl(row.imageUrl.trim())) {
        patchRow(product.id, { error: 'Ссылка на фото должна начинаться с https://' })
        return
      }

      if (row.affiliateUrl.trim() && !isAllowedAffiliateUrl(row.affiliateUrl.trim())) {
        patchRow(product.id, {
          error: 'Партнёрская ссылка должна быть https на домене mobz.site или mobz.market',
        })
        return
      }

      patchRow(product.id, { saving: true, error: null, saved: false })

      try {
        // В URL — id строки каталога (`products.id`, uuid). `productId` —
        // это артикул маркетплейса, по нему фильтровать нельзя.
        const res = await fetch(
          `/api/videos/${videoId}/products/${encodeURIComponent(product.id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: row.title.trim(),
              price: row.price.trim(),
              imageUrl: row.imageUrl.trim(),
              // Пустая строка — явный сброс партнёрской ссылки
              affiliateUrl: row.affiliateUrl.trim(),
            }),
          }
        )

        const data = await res.json().catch(() => ({}))

        if (!res.ok) {
          patchRow(product.id, { saving: false, error: data.error || 'Не удалось сохранить' })
          return
        }

        patchRow(product.id, { saving: false, saved: true, error: null })
        onChanged?.()
      } catch {
        patchRow(product.id, { saving: false, error: 'Ошибка сети' })
      }
    },
    [rows, videoId, patchRow, onChanged]
  )

  const handleDelete = useCallback(
    async (product: EditorProduct) => {
      const row = rows[product.id]
      if (!row || row.saving) return

      patchRow(product.id, { saving: true, error: null })

      try {
        const res = await fetch(
          `/api/videos/${videoId}/products/${encodeURIComponent(product.id)}`,
          { method: 'DELETE' }
        )

        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          patchRow(product.id, { saving: false, error: data.error || 'Не удалось убрать товар' })
          return
        }

        setProducts((prev) => (prev ? prev.filter((item) => item.id !== product.id) : prev))
        setRows((prev) => {
          const next = { ...prev }
          delete next[product.id]
          return next
        })
        onChanged?.()
      } catch {
        patchRow(product.id, { saving: false, error: 'Ошибка сети' })
      }
    },
    [rows, videoId, patchRow, onChanged]
  )

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white/70">Товары</h3>
        {status === 'error' && (
          <button
            type="button"
            onClick={() => void load()}
            className="text-xs text-[var(--accent)] hover:text-[var(--accent-hover)]"
          >
            Повторить
          </button>
        )}
      </div>

      {status === 'loading' && <p className="text-sm text-white/40">Загрузка товаров…</p>}

      {status === 'error' && (
        <p className="text-sm text-red-400 bg-red-500/10 rounded-xl p-3">
          Не удалось загрузить товары
        </p>
      )}

      {status === 'ready' && products?.length === 0 && (
        <p className="text-sm text-white/40">
          К видео не привязан ни один товар. Добавить можно при загрузке видео.
        </p>
      )}

      {status === 'ready' &&
        products?.map((product) => {
          const row = rows[product.id]
          if (!row) return null

          return (
            <div key={product.id} className="rounded-2xl bg-white/[0.03] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-white/45 truncate">
                  {product.marketplaceLabel || 'Маркетплейс'}
                  {product.productId ? ` · ${product.productId}` : ''}
                </p>
                {row.confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-white/60">Убрать?</span>
                    <button
                      type="button"
                      onClick={() => void handleDelete(product)}
                      disabled={row.saving}
                      className="text-xs px-2 py-1 rounded-lg bg-red-500 text-white disabled:opacity-50"
                    >
                      Да
                    </button>
                    <button
                      type="button"
                      onClick={() => patchRow(product.id, { confirmDelete: false })}
                      disabled={row.saving}
                      className="text-xs px-2 py-1 rounded-lg bg-white/10 text-white/70"
                    >
                      Нет
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => patchRow(product.id, { confirmDelete: true })}
                    disabled={row.saving}
                    className="text-xs text-white/40 hover:text-red-400 transition-colors disabled:opacity-40"
                    aria-label={`Убрать товар ${
                      product.marketplaceLabel || product.productId || ''
                    }`.trim()}
                  >
                    Убрать
                  </button>
                )}
              </div>

              <div>
                <label htmlFor={`product-title-${product.id}`} className="block text-xs text-white/40 mb-1">
                  Название
                </label>
                <input
                  id={`product-title-${product.id}`}
                  value={row.title}
                  onChange={(e) =>
                    patchRow(product.id, { title: e.target.value, saved: false, error: null })
                  }
                  maxLength={MAX_PRODUCT_TITLE_LENGTH}
                  placeholder={product.displayTitle}
                  disabled={row.saving}
                  className="fade-input w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor={`product-price-${product.id}`} className="block text-xs text-white/40 mb-1">
                    Цена
                  </label>
                  <input
                    id={`product-price-${product.id}`}
                    inputMode="decimal"
                    value={row.price}
                    onChange={(e) =>
                      patchRow(product.id, { price: e.target.value, saved: false, error: null })
                    }
                    placeholder="2 990"
                    disabled={row.saving}
                    className="fade-input w-full"
                  />
                </div>
                <div>
                  <label htmlFor={`product-image-${product.id}`} className="block text-xs text-white/40 mb-1">
                    Фото (https)
                  </label>
                  <input
                    id={`product-image-${product.id}`}
                    type="url"
                    value={row.imageUrl}
                    onChange={(e) =>
                      patchRow(product.id, { imageUrl: e.target.value, saved: false, error: null })
                    }
                    placeholder="https://…"
                    disabled={row.saving}
                    className="fade-input w-full"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`product-affiliate-${product.id}`}
                  className="block text-xs text-white/40 mb-1"
                >
                  Партнёрская ссылка (Mobzio)
                </label>
                <input
                  id={`product-affiliate-${product.id}`}
                  type="url"
                  value={row.affiliateUrl}
                  onChange={(e) =>
                    patchRow(product.id, { affiliateUrl: e.target.value, saved: false, error: null })
                  }
                  placeholder="https://brand.mobz.site/…"
                  disabled={row.saving}
                  className="fade-input w-full"
                />
                <p className="mt-1 text-[11px] text-white/25">
                  Ссылка из кабинета Mobzio. Если заполнена, «Купить» ведёт по ней,
                  а исходная ссылка маркетплейса остаётся для аналитики.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSave(product)}
                  disabled={row.saving}
                  className="text-xs px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white font-medium hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50"
                >
                  {row.saving ? 'Сохранение…' : 'Сохранить'}
                </button>
                {row.saved && (
                  <span role="status" className="text-xs text-emerald-400">
                    Сохранено
                  </span>
                )}
                {row.error && (
                  <span role="alert" className="text-xs text-red-400">
                    {row.error}
                  </span>
                )}
              </div>
            </div>
          )
        })}
    </div>
  )
}
