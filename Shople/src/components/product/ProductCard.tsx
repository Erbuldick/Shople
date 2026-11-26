'use client'

import { useState } from 'react'
import Image from 'next/image'
import { buildProductUrl, withAttribution, openProductUrl } from '@/lib/deeplink'
import type { Marketplace } from '@/types'

interface ProductCardProps {
  title: string
  price: string
  imageUrl: string
  deeplink?: string
  /** Для fallback-ссылки, если deeplink не задан */
  marketplace?: Marketplace | null
  productId?: string | null
  videoId?: string
  onBuy?: (productTitle: string) => void
  showButton?: boolean
}

export default function ProductCard({
  title,
  price,
  imageUrl,
  deeplink = '#',
  marketplace = null,
  productId = null,
  videoId,
  onBuy,
  showButton = false,
}: ProductCardProps) {
  const [imageLoaded, setImageLoaded] = useState(false)

  const baseUrl = buildProductUrl({ deeplink, marketplace, productId })
  const url = withAttribution(baseUrl, marketplace, videoId)
  const hasLink = url !== '#'

  const handleBuy = () => {
    if (hasLink) {
      openProductUrl(url)
    }
    onBuy?.(title)
  }

  return (
    <div className={`fade-card p-3 ${showButton ? '' : 'fade-up'}`}>
      <div className="flex gap-3">
        {/* Product Image */}
        <div className="relative w-14 h-14 flex-shrink-0 rounded-xl overflow-hidden bg-white/5">
          {!imageUrl ? (
            <span className="absolute inset-0 flex items-center justify-center text-xl">🛍️</span>
          ) : (
            <>
              {!imageLoaded && (
                <div className="absolute inset-0 bg-white/5 animate-pulse rounded-xl" />
              )}
              <Image
                src={imageUrl}
                alt={title}
                fill
                sizes="56px"
                className={`object-cover transition-all duration-500 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
                onLoad={() => setImageLoaded(true)}
              />
            </>
          )}
        </div>

        {/* Product Info */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <h3 className="text-white/90 font-medium text-xs leading-snug line-clamp-2 mb-1">
            {title}
          </h3>
          {price ? (
            <p className="text-[var(--accent)] font-semibold text-sm">{price}</p>
          ) : null}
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
