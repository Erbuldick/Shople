'use client'

import { useState } from 'react'
import Image from 'next/image'

interface ProductCardProps {
  title: string
  price: string
  imageUrl: string
  deeplink?: string
  onBuy?: (productTitle: string) => void
  showButton?: boolean
}

export default function ProductCard({ title, price, imageUrl, deeplink = '#', onBuy, showButton = false }: ProductCardProps) {
  const [imageLoaded, setImageLoaded] = useState(false)

  const handleBuy = () => {
    if (deeplink !== '#') {
      window.open(deeplink, '_blank')
    }
    onBuy?.(title)
  }

  return (
    <div className={`fade-card p-3 ${showButton ? '' : 'fade-up'}`}>
      <div className="flex gap-3">
        {/* Product Image */}
        <div className="relative w-14 h-14 flex-shrink-0 rounded-xl overflow-hidden bg-white/5">
          {!imageUrl ? (
            // Нет картинки — не грузим next/image и не подставляем битый файл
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
        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <h3 className="text-white/90 font-medium text-xs leading-snug line-clamp-2 mb-0.5">
              {title}
            </h3>
            <p className="text-[var(--accent)] font-semibold text-sm">
              {price}
            </p>
          </div>
        </div>

        {/* Buy button */}
        {showButton && (
          <button
            onClick={handleBuy}
            className="flex-shrink-0 w-9 h-9 bg-[var(--accent)] text-white rounded-xl flex items-center justify-center hover:bg-[var(--accent-hover)] transition-colors"
            aria-label="Купить"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}
