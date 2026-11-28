'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import type Hls from 'hls.js'
import { useVideoVisibility } from '@/hooks/useVideoVisibility'

interface HlsPlayerProps {
  hlsUrl: string | null
  isActive: boolean
  onPlay?: () => void
  onPause?: () => void
  /** Запускать воспроизведение сразу после загрузки (для модалки) */
  autoPlay?: boolean
  /** preload для <video>: активному — auto, соседям — metadata */
  preload?: 'none' | 'metadata' | 'auto'
}

export default function HlsPlayer({
  hlsUrl,
  isActive,
  onPlay,
  onPause,
  autoPlay = false,
  preload = 'metadata',
}: HlsPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const hlsRef = useRef<Hls | null>(null)
  const [isPlaying, setIsPlaying] = useState(true)
  // По умолчанию пробуем играть СО ЗВУКОМ; если браузер запретит — уйдём в muted
  const [isMuted, setIsMuted] = useState(false)
  /**
   * Звук выключен не пользователем, а браузером (autoplay policy).
   * Только в этом случае первый клик по странице возвращает звук.
   * Ручное выключение через кнопку не должно перехватываться глобальным кликом.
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

    try {
      video.muted = false
      await video.play()
      setIsMuted(false)
      setAutoMuted(false)
      setIsPlaying(true)
      setShowPlayBtn(false)
      return
    } catch {
      // Браузер запретил звук при автоплее — играем без звука
    }

    try {
      video.muted = true
      setIsMuted(true)
      setAutoMuted(true)
      await video.play()
      setIsPlaying(true)
      setShowPlayBtn(false)
    } catch {
      setIsPlaying(false)
      setShowPlayBtn(true)
    }
  }, [])

  // Возвращаем звук после первого взаимодействия — но только если его
  // заблокировал браузер, а не пользователь кнопкой.
  useEffect(() => {
    if (!autoMuted) return

    const unmute = () => {
      const video = videoRef.current
      if (!video) return
      video.muted = false
      setIsMuted(false)
      setAutoMuted(false)
      if (video.paused) {
        video.play().catch(() => {})
      }
    }

    document.addEventListener('pointerdown', unmute)
    document.addEventListener('keydown', unmute)

    return () => {
      document.removeEventListener('pointerdown', unmute)
      document.removeEventListener('keydown', unmute)
    }
  }, [autoMuted])

  const toggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    const video = videoRef.current
    if (!video) return
    const nextMuted = !video.muted
    video.muted = nextMuted
    setIsMuted(nextMuted)
    // Ручное управление звуком отменяет «автоматический» возврат звука
    setAutoMuted(false)
  }, [])

  const handleTogglePlay = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      const video = videoRef.current
      if (!video) return

      if (video.paused) {
        tryPlay()
        onPlay?.()
      } else {
        video.pause()
        setIsPlaying(false)
        setShowPlayBtn(true)
        onPause?.()
      }
    },
    [onPlay, onPause, tryPlay]
  )

  const { ref: containerRef, isVisible } = useVideoVisibility(
    () => {
      if (isActive) {
        tryPlay()
        onPlay?.()
      }
    },
    () => {
      const video = videoRef.current
      if (video && isActive) {
        video.pause()
        setIsPlaying(false)
        onPause?.()
      }
    }
  )

  useEffect(() => {
    const video = videoRef.current
    if (!video || !hlsUrl) return

    let cancelled = false

    // Освобождаем предыдущий hls.js инстанс
    if (hlsRef.current) {
      hlsRef.current.destroy()
      hlsRef.current = null
    }

    // - .m3u8             → HLS через hls.js (или нативно в Safari)
    // - остальное (.mp4…) → прямой src, hls.js не нужен
    const isHlsSource = hlsUrl.endsWith('.m3u8')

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
        if (isVisible && isActive) {
          tryPlay()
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
      if (autoPlay || (isVisible && isActive)) {
        tryPlay()
      }
    }

    // Источник истины — события самого <video>, а не наши догадки.
    const handlePlaying = () => {
      setIsPlaying(true)
      setShowPlayBtn(false)
    }

    const handlePause = () => {
      setIsPlaying(false)
      setShowPlayBtn(true)
    }

    const handleEnded = () => {
      setIsPlaying(false)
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
  }, [hlsUrl, isVisible, isActive, autoPlay, tryPlay])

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
        onClick={handleTogglePlay}
      />

      {/* Play/Pause overlay — без затемнения: при переключении видео
          полупрозрачный слой выглядел как мигание чёрного кадра */}
      {showPlayBtn && (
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

      {/* Mute button — top right */}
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
    </div>
  )
}
