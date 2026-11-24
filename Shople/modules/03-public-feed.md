# Модуль 3: Публичная Лента

## Цель
Создать fullscreen snap-scroll ленту с react-vertical-feed.

### Компоненты
1. `src/components/feed/PublicFeed.tsx` — основной контейнер
2. `src/components/feed/FeedItem.tsx` — один элемент ленты
3. `src/app/page.tsx` — главная страница

### Особенности
- `react-vertical-feed` с кастомным `renderItemOverlay`
- CSS `scroll-snap-type: y mandatory`
- IntersectionObserver для автовоспроизведения
- Каждый экран = одно видео

### API
```typescript
// src/lib/api/videos.ts
export async function getPublishedVideos() {
  const supabase = createServerClient(url, key)
  const { data } = await supabase
    .from('videos')
    .select('*, profiles(display_name), video_products(products(*))')
    .eq('status', 'published')
    .order('created_at', { ascending: false })
  return data
}
```

### Проверка
- [ ] Лента скроллится snap-режимом
- [ ] Видео воспроизводится при появлении на экране
- [ ] Видео ставится на паузу при уходе за экран
- [ ] Загружается список published видео из БД

## Ссылки
- [react-vertical-feed](https://github.com/...)
