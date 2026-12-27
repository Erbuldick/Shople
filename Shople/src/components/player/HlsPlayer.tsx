'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import type Hls from 'hls.js'
import { useVideoVisibility } from '@/hooks/useVideoVisibility'
import { isHlsUrl } from '@/lib/media'

interface HlsPlayerProps {
  hlsUrl: string | null
  isActive: boolean
  onPlay?: () => void
  onPause?: () => void
  /** Запускать воспроизведение сразу после загрузки (для модалки) */
  autoPlay?: boolean
  /** preload для <video>: активному — auto, неактивному источник не ставим */
  preload?: 'none' | 'metadata' | 'auto'
  /**
   * Глобальное состояние звука (controlled). Если не передано — плеер
   * держит собственное состояние, как в модалке предпросмотра.
   */
  muted?: boolean
  /**
   * Смена звука. persist=false означает «это не выбор пользователя»
   * (например, браузер запретил автоплей со звуком).
   */
  onMutedChange?: (next: boolean, options?: { persist?: boolean }) => void
  /** Скрыть встроенную кнопку звука (когда она вынесена в панель). */
  hideMuteButton?: boolean
  /** Кадр-заглушка, пока видео не загрузилось (убирает чёрное мигание). */
  poster?: string | null
  /**
   * Публикует управление активным плеером наружу (горячие клавиши).
   * Заполняется только когда слайд активен.
   */
  controlsRef?: React.MutableRefObject<{ togglePlay: () => void } | null>
}

export default function HlsPlayer({
  hlsUrl,
  isActive,
  onPlay,
  onPause,
  autoPlay = false,
  preload = 'metadata',
  muted: mutedProp,
  onMutedChange,
  hideMuteButton = false,
  controlsRef,
  poster = null,
}: HlsPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const hlsRef = useRef<Hls | null>(null)
  // Собственное состояние нужно, только если родитель не управляет звуком
  const [internalMuted, setInternalMuted] = useState(false)
  const isControlled = mutedProp !== undefined
  const isMuted = isControlled ? mutedProp : internalMuted

  const applyMuted = useCallback(
    (next: boolean, options?: { persist?: boolean }) => {
      if (isControlled) {
        onMutedChange?.(next, options)
      } else {
        setInternalMuted(next)
      }
    },
    [isControlled, onMutedChange]
  )

  /**
   * Звук выключен не пользователем, а браузером (autoplay policy).
   * Только в этом случае первый клик по странице возвращает звук.
   */
  const [autoMuted, setAutoMuted] = useState(false)
  const [showPlayBtn, setShowPlayBtn] = useState(false)

  /**
   * Пытается запустить видео со звуком.
   * Если браузер блокирует автоплей со звуком — переключаемся на muted.
   */
  const tryPlay = useCallback(async () => {
    const video = videoRef.current
    if (!video) return

    // Пользователь выключил звук — не пытаемся его вернуть
    if (isMuted) {
      try {
        video.muted = true
        await video.play()
        setShowPlayBtn(false)
        return
      } catch {
        setShowPlayBtn(true)
        return
      }
    }

    try {
      video.muted = false
      await video.play()
      setShowPlayBtn(false)
      return
    } catch {
      // Браузер запретил звук при автоплее — играем без звука
    }

    try {
      video.muted = true
      applyMuted(true, { persist: false })
      setAutoMuted(true)
      await video.play()
      setShowPlayBtn(false)
    } catch {
      setShowPlayBtn(true)
    }
  }, [isMuted, applyMuted])

  /**
   * Свежие значения для асинхронных событий (loadeddata, manifest parsed).
   * Благодаря ref'ам эффект загрузки источника зависит только от URL
   * и НЕ пересоздаёт hls.js при смене активного слайда — иначе видео
   * сбрасывалось на 0 и при листании мигало чёрным кадром.
   */
  const tryPlayRef = useRef(tryPlay)
  const isActiveRef = useRef(isActive)
  const isVisibleRef = useRef(false)
  const autoPlayRef = useRef(autoPlay)

  useEffect(() => {
    tryPlayRef.current = tryPlay
  }, [tryPlay])

  useEffect(() => {
    isActiveRef.current = isActive
  }, [isActive])

  useEffect(() => {
    autoPlayRef.current = autoPlay
  }, [autoPlay])

  // Синхронизируем DOM с внешним состоянием звука
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.muted = isMuted
  }, [isMuted])

  // Возвращаем звук после первого взаимодействия — но только если его
  // заблокировал браузер, а не пользователь.
  useEffect(() => {
    if (!autoMuted) return

    const unmute = () => {
      const video = videoRef.current
      if (!video) return
      video.muted = false
      applyMuted(false, { persist: false })
      setAutoMuted(false)
      if (video.paused && isActiveRef.current && isVisibleRef.current) {
        video.play().catch(() => {})
      }
      document.removeEventListener('pointerdown', unmute)
      document.removeEventListener('keydown', unmute)
    }

    document.addEventListener('pointerdown', unmute)
    document.addEventListener('keydown', unmute)

    return () => {
      document.removeEventListener('pointerdown', unmute)
      document.removeEventListener('keydown', unmute)
    }
  }, [autoMuted, applyMuted])

  const toggleMute = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      const video = videoRef.current
      if (!video) return
      const nextMuted = !isMuted
      video.muted = nextMuted
      applyMuted(nextMuted)
      // Ручное управление звуком отменяет «автоматический» возврат звука
      setAutoMuted(false)
    },
    [isMuted, applyMuted]
  )

  const togglePlayback = useCallback(() => {
    const video = videoRef.current
    if (!video) return

    if (video.paused) {
      tryPlay()
      onPlay?.()
    } else {
      video.pause()
      setShowPlayBtn(true)
      onPause?.()
    }
  }, [onPlay, onPause, tryPlay])

  const handleTogglePlay = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      togglePlayback()
    },
    [togglePlayback]
  )

  // Отдаём управление активным плеером наружу (горячие клавиши)
  useEffect(() => {
    if (!controlsRef) return
    if (!isActive) return

    controlsRef.current = { togglePlay: togglePlayback }
    return () => {
      if (controlsRef.current?.togglePlay === togglePlayback) {
        controlsRef.current = null
      }
    }
  }, [controlsRef, isActive, togglePlayback])

  const { ref: containerRef, isVisible } = useVideoVisibility(
    () => {
      isVisibleRef.current = true
      if (isActiveRef.current) {
        void tryPlayRef.current()
        onPlay?.()
      }
    },
    () => {
      isVisibleRef.current = false
      const video = videoRef.current
      if (video && isActiveRef.current) {
        video.pause()
        onPause?.()
      }
    }
  )

  useEffect(() => {
    isVisibleRef.current = isVisible
  }, [isVisible])

  /**
   * Активация/деактивация слайда.
   *
   * Источник к этому моменту уже ставит эффект загрузки: активный слайд
   * получает файл, неактивный его снимает. Здесь только пауза и play.
   *
   * Первый запуск пропускаем: стартовое воспроизведение запускают
   * loadeddata и IntersectionObserver. Иначе tryPlay с первого рендера
   * мог перебить паузу, которую пользователь нажал сразу после открытия.
   */
  const activationMountedRef = useRef(false)

  useEffect(() => {
    if (!activationMountedRef.current) {
      activationMountedRef.current = true
      return
    }

    const video = videoRef.current
    if (!video) return

    if (!isActive || !isVisible) {
      if (!video.paused) video.pause()
      return
    }

    // Кнопка Play могла остаться от паузы — не показываем её на активном
    // слайде, пока идёт попытка воспроизведения.
    setShowPlayBtn(false)
    void tryPlayRef.current()
  }, [isActive, isVisible])

  /**
   * Загрузка источника. Файл качается только на активном слайде:
   * сосед без `src` не тратит квоту Supabase. Уход со слайда снимает
   * источник и останавливает докачку.
   */
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const clearSource = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy()
        hlsRef.current = null
      }
      video.pause()
      video.removeAttribute('src')
      try {
        video.load()
      } catch {
        // jsdom не реализует load(); в браузере вызов останавливает докачку
      }
    }

    if (!hlsUrl || !isActive) {
      clearSource()
      return
    }

    let cancelled = false

    // Освобождаем предыдущий hls.js инстанс
    if (hlsRef.current) {
      hlsRef.current.destroy()
      hlsRef.current = null
    }

    // - .m3u8             → HLS через hls.js (или нативно в Safari)
    // - остальное (.mp4…) → прямой src, hls.js не нужен
    // Смотрим на путь, а не на конец строки: у ссылок бывают ?token=…
    const isHlsSource = isHlsUrl(hlsUrl)

    // hls.js подгружается динамически: для MP4 библиотека не грузится вообще
    const setupSource = async () => {
      if (!isHlsSource) {
        video.src = hlsUrl
        return
      }

      const { default: HlsLib } = await import('hls.js')
      if (cancelled) return

      if (!HlsLib.isSupported()) {
        // Нативный HLS (Safari)
        video.src = hlsUrl
        return
      }

      const hls = new HlsLib({
        enableWorker: true,
        lowLatencyMode: true,
      })

      hlsRef.current = hls
      hls.loadSource(hlsUrl)
      hls.attachMedia(video)

      hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
        if (isVisibleRef.current && isActiveRef.current) {
          void tryPlayRef.current()
        }
      })

      hls.on(HlsLib.Events.ERROR, (_event: unknown, data: { fatal: boolean; type: string }) => {
        if (data.fatal) {
          switch (data.type) {
            case HlsLib.ErrorTypes.NETWORK_ERROR:
              hls.startLoad()
              break
            case HlsLib.ErrorTypes.MEDIA_ERROR:
              hls.recoverMediaError()
              break
            default:
              hls.destroy()
              break
          }
        }
      })
    }

    void setupSource()

    const handleLoadedData = () => {
      if (autoPlayRef.current || (isVisibleRef.current && isActiveRef.current)) {
        void tryPlayRef.current()
      }
    }

    // Источник истины — события самого <video>, а не наши догадки.
    const handlePlaying = () => {
      setShowPlayBtn(false)
    }

    const handlePause = () => {
      // Пауза из-за ухода слайда из кадра/деактивации не должна показывать
      // кнопку Play: при въезде нового слайда она бы мигала поверх видео.
      if (isActiveRef.current && isVisibleRef.current) setShowPlayBtn(true)
    }

    const handleEnded = () => {
      setShowPlayBtn(true)
    }

    video.addEventListener('loadeddata', handleLoadedData)
    video.addEventListener('playing', handlePlaying)
    video.addEventListener('play', handlePlaying)
    video.addEventListener('pause', handlePause)
    video.addEventListener('ended', handleEnded)

    return () => {
      cancelled = true
      video.removeEventListener('loadeddata', handleLoadedData)
      video.removeEventListener('playing', handlePlaying)
      video.removeEventListener('play', handlePlaying)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('ended', handleEnded)
      if (hlsRef.current) {
        hlsRef.current.destroy()
        hlsRef.current = null
      }
    }
  }, [hlsUrl, isActive])

  return (
    <div ref={containerRef} className="relative w-full h-full bg-black">
      {/* Video */}
      <video
        ref={videoRef}
        className="w-full h-full object-cover lg:object-contain"
        muted={isMuted}
        playsInline
        loop
        preload={preload}
        poster={poster ?? undefined}
        onClick={handleTogglePlay}
      />

      {/* Play/Pause overlay — без затемнения: при переключении видео
          полупрозрачный слой выглядел как мигание чёрного кадра.
          Показываем только на активном слайде: у соседей он не должен
          «всплывать» при въезде в кадр. */}
      {showPlayBtn && isActive && (
        <div
          className="absolute inset-0 flex items-center justify-center cursor-pointer"
          onClick={handleTogglePlay}
        >
          <div className="w-20 h-20 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
            <svg className="w-10 h-10 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
      )}

      {/* Mute button — top right (скрывается, когда вынесена в панель) */}
      {!hideMuteButton && (
        <button
          onClick={toggleMute}
          className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white/70 hover:text-white transition-colors"
          aria-label={isMuted ? 'Включить звук' : 'Выключить звук'}
        >
        {isMuted ? (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
          </svg>
          )}
        </button>
      )}
    </div>
  )
}
