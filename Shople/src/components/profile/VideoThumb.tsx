'use client'

import { useEffect, useRef } from 'react'

interface VideoThumbProps {
  /** Прямая ссылка на видео (MP4/HLS-файл) для первого кадра и hover-превью */
  src?: string | null
  /** Готовая картинка-превью, если есть */
  poster?: string | null
  title: string
  /** Проигрывать при наведении (desktop) */
  hoverPlay?: boolean
  /**
   * Внешнее управление воспроизведением: если задано, hover-логика
   * отключается и плеер слушается этого значения. Нужно, когда поверх
   * кадра лежат кнопки/оверлеи, перехватывающие курсор.
   */
  playing?: boolean
  className?: string
}

/**
 * Превью видео 9:16:
 * 1) если есть poster — картинка;
 * 2) иначе <video preload="metadata"> — показывает первый кадр;
 * 3) если ссылки нет — градиент с первой буквой названия.
 * При hoverPlay на десктопе видео запускается при наведении и встаёт на паузу при уходе.
 */
export default function VideoThumb({
  src,
  poster,
  title,
  hoverPlay = false,
  playing,
  className = '',
}: VideoThumbProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const controlled = playing !== undefined

  // Внешнее управление (например, hover на всю карточку)
  useEffect(() => {
    if (!controlled) return
    const video = videoRef.current
    if (!video) return

    if (playing) {
      video.play().catch(() => {
        // Автоплей может быть заблокирован — остаёмся на первом кадре
      })
    } else {
      video.pause()
      try {
        video.currentTime = 0
      } catch {
        // некоторые источники не дают перематывать
      }
    }
  }, [controlled, playing])

  const handleEnter = () => {
    if (!hoverPlay || controlled) return
    const video = videoRef.current
    if (!video) return
    video.play().catch(() => {
      // Автоплей может быть заблокирован — оставляем первый кадр
    })
  }

  const handleLeave = () => {
    if (!hoverPlay || controlled) return
    const video = videoRef.current
    if (!video) return
    video.pause()
    try {
      video.currentTime = 0
    } catch {
      // некоторые источники не дают перематывать
    }
  }

  if (poster) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={poster}
        alt=""
        className={`w-full h-full object-cover ${className}`}
      />
    )
  }

  if (!src) {
    return (
      <div
        className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-[var(--accent)]/15 to-purple-500/15 ${className}`}
      >
        <span className="text-4xl font-bold text-white/20">
          {title?.[0]?.toUpperCase() ?? '🎬'}
        </span>
      </div>
    )
  }

  return (
    // Обработчики на обёртке: поверх кадра может лежать прозрачная кнопка,
    // и mouseenter на самом <video> не срабатывал бы.
    <div
      className={`w-full h-full ${className}`}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <video
        ref={videoRef}
        src={src}
        muted
        loop
        playsInline
        preload="metadata"
        className="w-full h-full object-cover"
      />
    </div>
  )
}
