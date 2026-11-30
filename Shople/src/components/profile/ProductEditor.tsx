'use client'

import { useCallback, useEffect, useState } from 'react'
import { MAX_PRODUCT_TITLE_LENGTH, isAllowedImageUrl } from '@/lib/product-input'
import { isAllowedAffiliateUrl, isAllowedProductUrl } from '@/lib/url-guard'
import { detectMarketplace, marketplaceLabel, type Marketplace } from '@/lib/marketplace'
import { canMove, moveProduct } from '@/lib/product-order'
import { MAX_PRODUCTS_PER_MARKETPLACE } from '@/lib/constants'

export interface EditorProduct {
  id: string
  title: string
  price: number | null
  imageUrl: string | null
  displayTitle: string
  marketplace: Marketplace | null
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

/** Состояние полей товара: одно и то же при загрузке списка и при добавлении. */
function makeRow(product: EditorProduct): RowState {
  return {
    title: product.title,
    price: product.price !== null ? String(product.price) : '',
    imageUrl: product.imageUrl ?? '',
    affiliateUrl: product.affiliateUrl ?? '',
    saving: false,
    saved: false,
    confirmDelete: false,
    error: null,
  }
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

  /** Добавление товара к существующему видео. */
  const [addOpen, setAddOpen] = useState(false)
  const [addMoreOpen, setAddMoreOpen] = useState(false)
  const [addForm, setAddForm] = useState({
    url: '',
    title: '',
    price: '',
    imageUrl: '',
    affiliateUrl: '',
  })
  const [addError, setAddError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  /** Перестановка: пока запрос в пути, стрелки неактивны. */
  const [reordering, setReordering] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)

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
      setRows(Object.fromEntries(list.map((product) => [product.id, makeRow(product)])))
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

  /**
   * Добавление товара: сначала проверки на клиенте (тот же allowlist, что на
   * сервере), затем POST. Ответ содержит уже готовый для редактора товар,
   * поэтому список дополняется без повторной загрузки.
   */
  /**
   * Перестановка товара в общем порядке видео.
   *
   * Список меняется сразу (оптимистично), чтобы стрелка отвечала мгновенно;
   * при ошибке возвращаем прежний порядок и показываем сообщение. Сервер
   * принимает полный список id — набор обязан совпасть с текущими связями.
   */
  const handleMove = useCallback(
    async (product: EditorProduct, direction: 'up' | 'down') => {
      if (reordering) return

      const current = products ?? []
      const next = moveProduct(current, product.id, direction)
      if (!next) return

      const previous = current
      setOrderError(null)
      setProducts(next)
      setReordering(true)

      try {
        const res = await fetch(`/api/videos/${videoId}/products/order`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order: next.map((item) => item.id) }),
        })

        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          setProducts(previous)
          setOrderError(data.error || 'Не удалось изменить порядок')
          return
        }

        onChanged?.()
      } catch {
        setProducts(previous)
        setOrderError('Ошибка сети')
      } finally {
        setReordering(false)
      }
    },
    [reordering, products, videoId, onChanged]
  )

  const handleAdd = useCallback(async () => {
    if (adding) return

    const url = addForm.url.trim()
    if (!url || !isAllowedProductUrl(url)) {
      setAddError('Ссылка должна вести на товар Wildberries, Ozon, Яндекс Маркета или Kaspi')
      return
    }

    // Лимит считается по маркетплейсу введённой ссылки, а не по видео целиком
    const marketplace = detectMarketplace(url)
    const sameMarketplace = (products ?? []).filter(
      (item) => item.marketplace === marketplace
    ).length

    if (sameMarketplace >= MAX_PRODUCTS_PER_MARKETPLACE) {
      setAddError(
        `У ${marketplaceLabel(marketplace)} уже ${MAX_PRODUCTS_PER_MARKETPLACE} товаров — больше нельзя`
      )
      return
    }

    if (addForm.imageUrl.trim() && !isAllowedImageUrl(addForm.imageUrl.trim())) {
      setAddError('Ссылка на фото должна начинаться с https://')
      return
    }
    if (addForm.affiliateUrl.trim() && !isAllowedAffiliateUrl(addForm.affiliateUrl.trim())) {
      setAddError('Партнёрская ссылка должна быть https на домене mobz.site или mobz.market')
      return
    }

    setAdding(true)
    setAddError(null)

    try {
      const res = await fetch(`/api/videos/${videoId}/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productUrl: url,
          title: addForm.title.trim(),
          price: addForm.price.trim(),
          imageUrl: addForm.imageUrl.trim(),
          affiliateUrl: addForm.affiliateUrl.trim(),
        }),
      })

      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        setAddError(data.error || 'Не удалось добавить товар')
        return
      }

      if (data.product) {
        const created = data.product as EditorProduct
        setProducts((prev) => [...(prev ?? []), created])
        setRows((prev) => ({ ...prev, [created.id]: makeRow(created) }))
      } else {
        // Ответ без товара — перечитываем список, чтобы не показывать устаревшее
        await load()
      }

      setAddForm({ url: '', title: '', price: '', imageUrl: '', affiliateUrl: '' })
      setAddOpen(false)
      setAddMoreOpen(false)
      onChanged?.()
    } catch {
      setAddError('Ошибка сети')
    } finally {
      setAdding(false)
    }
  }, [adding, addForm, videoId, load, onChanged, products])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white/70">
          Товары
          {status === 'ready' && products && products.length > 0 && (
            <span className="ml-1.5 text-xs font-normal text-white/35">
              {/* Лимит считается по маркетплейсу, поэтому общий счётчик — без знаменателя */}
              {products.length} · до {MAX_PRODUCTS_PER_MARKETPLACE} на маркетплейс
            </span>
          )}
        </h3>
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

      {orderError && (
        <p role="alert" className="text-xs text-red-400">
          {orderError}
        </p>
      )}

      {status === 'error' && (
        <p className="text-sm text-red-400 bg-red-500/10 rounded-xl p-3">
          Не удалось загрузить товары
        </p>
      )}

      {status === 'ready' && products?.length === 0 && !addOpen && (
        <p className="text-sm text-white/40">
          К видео не привязан ни один товар.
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

                <div className="flex items-center gap-1 flex-shrink-0">
                  {/* Порядок общий: облачка строятся по первому товару группы
                      (0030), поэтому перестановка меняет и порядок облачков */}
                  <button
                    type="button"
                    onClick={() => void handleMove(product, 'up')}
                    disabled={row.saving || reordering || !canMove(products ?? [], product.id, 'up')}
                    aria-label={`Выше: ${product.displayTitle}`}
                    className="w-6 h-6 flex items-center justify-center rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-25 disabled:hover:bg-transparent"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMove(product, 'down')}
                    disabled={row.saving || reordering || !canMove(products ?? [], product.id, 'down')}
                    aria-label={`Ниже: ${product.displayTitle}`}
                    className="w-6 h-6 flex items-center justify-center rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-25 disabled:hover:bg-transparent"
                  >
                    ↓
                  </button>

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

      {/* Добавление товара к уже загруженному видео */}
      {status === 'ready' && (
        <div className="pt-1">
          {!addOpen && (
            <button
              type="button"
              onClick={() => {
                setAddOpen(true)
                setAddError(null)
              }}
              className="text-xs px-3 py-1.5 rounded-lg bg-white/10 text-white/85 font-medium hover:bg-white/20 transition-colors"
            >
              + Добавить товар
            </button>
          )}

          {addOpen && (
            <div
              data-testid="add-product-form"
              className="rounded-2xl bg-white/[0.03] border border-white/10 p-3 space-y-2"
            >
              <p className="text-xs font-medium text-white/60">Новый товар</p>

              <div>
                <label htmlFor="add-product-url" className="block text-xs text-white/40 mb-1">
                  Ссылка на товар
                </label>
                <input
                  id="add-product-url"
                  type="url"
                  value={addForm.url}
                  onChange={(e) => {
                    setAddForm((prev) => ({ ...prev, url: e.target.value }))
                    if (addError) setAddError(null)
                  }}
                  placeholder="https://www.ozon.ru/product/…"
                  disabled={adding}
                  className="fade-input w-full"
                />
                {/* Маркетплейс не выбирается руками: он определяется по домену
                    ссылки, иначе ключ каталога (marketplace, product_id) разойдётся
                    с фактическим адресом товара */}
                {addForm.url.trim() && isAllowedProductUrl(addForm.url.trim()) && (
                  <p className="mt-1 text-[11px] text-white/35">
                    {marketplaceLabel(detectMarketplace(addForm.url.trim()))} — определён по ссылке
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setAddMoreOpen((open) => !open)}
                disabled={adding}
                aria-expanded={addMoreOpen}
                className="text-xs text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors disabled:opacity-40"
              >
                {addMoreOpen ? 'Скрыть название и цену' : 'Добавить название и цену'}
              </button>

              {addMoreOpen && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={addForm.title}
                      onChange={(e) => setAddForm((prev) => ({ ...prev, title: e.target.value }))}
                      placeholder="Название товара"
                      maxLength={MAX_PRODUCT_TITLE_LENGTH}
                      disabled={adding}
                      className="fade-input w-full"
                      aria-label="Название нового товара"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={addForm.price}
                      onChange={(e) => setAddForm((prev) => ({ ...prev, price: e.target.value }))}
                      placeholder="Цена, например 2 990"
                      disabled={adding}
                      className="fade-input w-full"
                      aria-label="Цена нового товара"
                    />
                  </div>
                  <input
                    type="url"
                    value={addForm.imageUrl}
                    onChange={(e) => setAddForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
                    placeholder="Ссылка на фото (https://…)"
                    disabled={adding}
                    className="fade-input w-full"
                    aria-label="Фото нового товара"
                  />
                  <input
                    type="url"
                    value={addForm.affiliateUrl}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, affiliateUrl: e.target.value }))
                    }
                    placeholder="Партнёрская ссылка (https://brand.mobz.site/…)"
                    disabled={adding}
                    className="fade-input w-full"
                    aria-label="Партнёрская ссылка нового товара"
                  />
                </div>
              )}

              {addError && (
                <p role="alert" className="text-xs text-red-400">
                  {addError}
                </p>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleAdd()}
                  disabled={adding || !addForm.url.trim()}
                  className="text-xs px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white font-medium hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50"
                >
                  {adding ? 'Добавляем…' : 'Добавить'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddOpen(false)
                    setAddMoreOpen(false)
                    setAddError(null)
                  }}
                  disabled={adding}
                  className="text-xs px-3 py-1.5 rounded-lg bg-white/10 text-white/70 hover:bg-white/20 transition-colors disabled:opacity-50"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
