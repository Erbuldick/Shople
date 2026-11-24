# Модуль 4: HLS Плейер

## Цель
Интегрировать hls.js для воспроизведения HLS-потоков от VdoHide.

### Компоненты
1. `src/components/player/HlsPlayer.tsx` — основной компонент
2. `src/hooks/useVideoVisibility.ts` — хук для отслеживания видимости

### Логика
```typescript
// src/components/player/HlsPlayer.tsx
useEffect(() => {
  if (!videoRef.current || !hlsUrl) return
  const video = videoRef.current

  if (Hls.isSupported()) {
    const hls = new Hls()
    hls.loadSource(hlsUrl)
    hls.attachMedia(video)
    hls.on(Hls.Events.MANIFEST_PARSED, () => { video.play() })
    return () => { hls.destroy() }
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = hlsUrl
    video.addEventListener('loadedmetadata', () => { video.play() })
  }
}, [hlsUrl])
```

### Особенности
- `muted` при autoplay (требование браузеров)
- play/pause через IntersectionObserver
- `hls.destroy()` при размонтировании (memory leak prevention)
- `object-fit: cover` для видео

### Проверка
- [ ] HLS-поток воспроизводится
- [ ] Autoplay (muted) работает
- [ ] hls.js корректно уничтожается при unmount
- [ ] Нет memory leaks при быстром скролле

## Ссылки
- [hls.js Docs](https://github.com/video-dev/hls.js)
