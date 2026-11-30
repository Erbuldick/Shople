'use client'

import { useEffect, useState } from 'react'

interface EridBannerProps {
  eridToken?: string | null
  authorName?: string | null
  videoId: string // W2: Add videoId to reset state
}

export default function EridBanner({
  eridToken,
  authorName,
  videoId,
}: EridBannerProps) {
  // W2: Reset clean screen state when video changes
  const [isCleanScreen, setIsCleanScreen] = useState(false)

  useEffect(() => {
    setIsCleanScreen(false)
  }, [videoId])

  return (
    <div className="fixed top-0 left-0 right-0 z-40 fade-up">
      {/* В режиме «чистого экрана» прячем всю плашку, а не только кнопку */}
      {!isCleanScreen && (
        <div className="px-4 py-4 flex items-center justify-between max-w-7xl mx-auto">
          {/* Left: erid. Без токена показываем общую пометку — так было и раньше. */}
          <div className="flex items-center gap-2">
            {eridToken ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-5 h-5 bg-white/10 backdrop-blur-sm rounded-full text-[10px] font-bold text-white/70">
                  Р
                </span>
                <span className="text-xs text-white/40 font-medium">{eridToken}</span>
              </div>
            ) : (
              <span className="text-xs text-white/30 font-medium">Реклама</span>
            )}
          </div>

          {/* Right: author + toggle */}
          <div className="flex items-center gap-4">
            {authorName && (
              <span className="text-xs text-white/50 font-medium">@{authorName}</span>
            )}

            <button
              onClick={() => setIsCleanScreen(true)}
              className="w-8 h-8 flex items-center justify-center text-white/30 hover:text-white/60 transition-colors"
              aria-label="Скрыть интерфейс"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Clean screen overlay */}
      {isCleanScreen && (
        <button
          onClick={() => setIsCleanScreen(false)}
          className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-white/5 backdrop-blur-lg px-4 py-2 rounded-full text-sm text-white/50 hover:text-white/80 transition-colors fade-in"
        >
          Показать интерфейс
        </button>
      )}
    </div>
  )
}
