# Модуль 12: Аналитика

## Цель
Реализовать write-only аналитику через таблицу video_events.

### Компоненты
1. `src/lib/analytics.ts` — утилита для отправки событий
2. `src/hooks/useAnalytics.ts` — хук для отслеживания просмотров

### Логика
```typescript
// src/lib/analytics.ts
import { createBrowserClient } from '@supabase/ssr'

const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

export async function trackEvent(videoId: string, eventType: 'video_started' | 'video_completed' | 'product_clicked') {
  await supabase
    .from('video_events')
    .insert({ video_id: videoId, event_type: eventType })
    .select() // НЕ вызывать! RLS заблокирует
    // Правильно:
    .insert({ video_id: videoId, event_type: eventType }, { returning: 'minimal' })
}
```

### События
| Событие | Когда触发 |
|---------|-----------|
| video_started | При autoplay видео |
| video_completed | Когда 80%+ видео просмотрено |
| product_clicked | При клике на «Купить» |

### Проверка
- [ ] INSERT работает для anon и auth
- [ ] SELECT заблокирован RLS
- [ ] Дашборд показывает корректные данные
- [ ] Нет ошибок в консоли

## Ссылки
- [Supabase Write-Only Tables](https://supabase.com/docs/guides/database/row-level-security)
