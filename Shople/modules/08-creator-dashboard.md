# Модуль 8: Creator Studio — Дашборд

## Цель
Создать дашборд с обзором статистики автора.

### Компоненты
1. `src/app/creatorstudio/page.tsx` — главная Creator Studio
2. `src/components/dashboard/StatsCards.tsx` — карточки со статистикой
3. `src/components/dashboard/Chart.tsx` — графики (recharts)
4. `src/components/dashboard/RecentVideos.tsx` — список последних видео

### Данные
```typescript
// src/lib/api/analytics.ts
export async function getDashboardStats(creatorId: string) {
  const supabase = createServerClient(url, key)
  // Просмотры
  const { count: views } = await supabase
    .from('video_events')
    .select('*', { count: 'exact', head: true })
    .eq('event_type', 'video_started')
  // Клик
  const { count: clicks } = await supabase
    .from('video_events')
    .select('*', { count: 'exact', head: true })
    .eq('event_type', 'product_clicked')
  // Конверсия
  const conversion = views ? (clicks / views * 100) : 0
  return { views, clicks, conversion }
}
```

### UI
- Тёмный фон, карточки с данными
- 3 карточки: просмотры, клики, конверсия (%)
- Линейный график (recharts) за 7/30 дней
- Таблица последних 5 видео с мини-статистикой

### Проверка
- [ ] Цифры коррелируют с данными из Supabase UI
- [ ] График обновляется при смене периода
- [ ] Таблица видео актуальна

## Ссылки
- [recharts](https://recharts.org)
