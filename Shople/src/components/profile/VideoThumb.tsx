'use client'

import { useEffect, useRef, useState } from 'react'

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
 * Превью видео 9:16.
 *
 * Файл ролика не качается, пока карточку не навели или не передали playing:
 * сетка поиска и кабинет иначе съедали квоту Supabase ещё до просмотра.
 * Пока видео не нужно — обложка или буква названия.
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
  const [hovered, setHovered] = useState(false)
  const controlled = playing !== undefined
  const interactive = hoverPlay || controlled
  const shouldLoad = interactive
    ? controlled
      ? Boolean(playing)
      : hovered
    : Boolean(src) && !poster

  useEffect(() => {
    const video = videoRef.current
    if (!video || !shouldLoad) return

    if (!interactive || (controlled ? playing : hovered)) {
      video.play().catch(() => {
        // Автоплей может быть заблокирован — остаёмся на первом кадре
      })
      return
    }

    video.pause()
  }, [shouldLoad, interactive, controlled, playing, hovered])

  const handleEnter = () => {
    if (!hoverPlay || controlled) return
    setHovered(true)
  }

  const handleLeave = () => {
    if (!hoverPlay || controlled) return
    setHovered(false)
    const video = videoRef.current
    if (!video) return
    video.pause()
    try {
      video.currentTime = 0
    } catch {
      // некоторые источники не дают перематывать
    }
  }

  if (!src && !poster) {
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

  if (!shouldLoad) {
    return (
      <div
        className={`w-full h-full ${className}`}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
      >
        {poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[var(--accent)]/15 to-purple-500/15">
            <span className="text-4xl font-bold text-white/20">
              {title?.[0]?.toUpperCase() ?? '🎬'}
            </span>
          </div>
        )}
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
        src={src ?? undefined}
        poster={poster ?? undefined}
        muted
        loop
        playsInline
        preload={interactive ? 'auto' : 'metadata'}
        className="w-full h-full object-cover"
      />
    </div>
  )
}
