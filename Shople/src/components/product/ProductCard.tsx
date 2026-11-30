'use client'

import { useEffect, useState } from 'react'
import { buildProductUrl, withAttribution, openProductUrl } from '@/lib/deeplink'
import { isKnownMarketplace, marketplaceLabel } from '@/lib/marketplace'
import type { Marketplace } from '@/types'

interface ProductCardProps {
  title: string
  price: string
  imageUrl: string
  deeplink?: string
  /** Партнёрская короткая ссылка (Mobzio): приоритетнее `deeplink`. */
  affiliateUrl?: string | null
  /** Для fallback-ссылки, если deeplink не задан */
  marketplace?: Marketplace | string | null
  productId?: string | null
  videoId?: string
  onBuy?: (productTitle: string) => void
  showButton?: boolean
}

/**
 * Карточка товара — главный элемент витрины.
 *
 * Название приходит уже нормализованным (`mapVideoProducts`): оверрайд →
 * каталог → «Товар <маркетплейс>». Здесь только раскладка и фолбэки картинки.
 * Маркетплейс показываем меткой, если название его ещё не содержит —
 * иначе «Товар Ozon · Ozon» дублировался бы.
 *
 * Ссылка: партнёрская (Mobzio) → каноническая → собранная по маркетплейсу.
 */
export default function ProductCard({
  title,
  price,
  imageUrl,
  deeplink = '#',
  affiliateUrl = null,
  marketplace = null,
  productId = null,
  videoId,
  onBuy,
  showButton = false,
}: ProductCardProps) {
  // Если картинка битая — показываем эмодзи-заглушку, а не пульсирующий скелетон
  const [imageFailed, setImageFailed] = useState(false)

  // Новая картинка (после редактирования товара) — снова пробуем загрузить
  useEffect(() => {
    setImageFailed(false)
  }, [imageUrl])

  const resolvedMarketplace: Marketplace | null = isKnownMarketplace(marketplace ?? null)
    ? (marketplace as Marketplace)
    : null

  const baseUrl = buildProductUrl({
    deeplink,
    affiliateUrl,
    marketplace: resolvedMarketplace,
    productId,
  })
  const url = withAttribution(baseUrl, resolvedMarketplace, videoId)
  const hasLink = url !== '#'

  const label = marketplaceLabel(resolvedMarketplace)
  const showMarketplace = !!label && !title.toLowerCase().includes(label.toLowerCase())

  const handleBuy = () => {
    if (hasLink) {
      openProductUrl(url)
    }
    onBuy?.(title)
  }

  return (
    <div className={`fade-card p-3 ${showButton ? '' : 'fade-up'}`}>
      <div className="flex gap-3">
        {/* Product Image. Без opacity-анимации: карточка перемонтируется
            при листании ленты, и fade каждый раз выглядел как мерцание. */}
        <div className="relative w-14 h-14 flex-shrink-0 rounded-xl overflow-hidden bg-white/5">
          {!imageUrl || imageFailed ? (
            <span className="absolute inset-0 flex items-center justify-center text-xl">🛍️</span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
              onError={() => setImageFailed(true)}
            />
          )}
        </div>

        {/* Product Info */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <h3 className="text-white/90 font-medium text-xs leading-snug line-clamp-2 mb-1">
            {title}
          </h3>
          {(showMarketplace || price) && (
            <p className="text-[11px] leading-none flex items-center gap-1.5 flex-wrap">
              {showMarketplace && <span className="text-white/35">{label}</span>}
              {showMarketplace && price && <span className="text-white/20">·</span>}
              {price && (
                <span
                  className="text-[var(--accent)] font-semibold text-sm"
                  data-testid="product-price"
                >
                  {price}
                </span>
              )}
            </p>
          )}
        </div>

        {/* Buy button */}
        {showButton && (
          <button
            onClick={handleBuy}
            disabled={!hasLink}
            className="self-center flex-shrink-0 w-9 h-9 bg-[var(--accent)] text-white rounded-xl flex items-center justify-center hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label={hasLink ? 'Купить' : 'Ссылка на товар недоступна'}
            title={hasLink ? 'Купить' : 'Ссылка недоступна'}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}
