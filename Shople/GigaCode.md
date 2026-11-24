# Shople — Architecture Guide

## Navigation System

### Desktop (≥1024px) — Sidebar + TopBar
```
┌────────┬──────────────────────────────┐
│ Shople │  🔍 Поиск  👤 [Имя]          │  ← TopBar
│        │                               │
│ Навигация:                        │
│ 🏠 Лента                          │
│ 🔥 Популярное                     │  ← Sidebar
│ 🔍 Поиск                          │
│ ──────────────────────────        │
│ 👤 Мой кабинет                    │
│ ⚙️ Настройки                      │
│ ──────────────────────────        │
│ 📤 Загрузить видео                │
└────────┴──────────────────────────────┘
```

### Mobile (<1024px) — BottomBar + TopBar
```
┌──────────────────────────────┐
│ Shople  🔍  📤               │  ← TopBar
│                              │
│        [КОНТЕНТ]             │
│                              │
├──────────────────────────────┤
│ 🏠  🔥  🔍  📤  👤           │  ← BottomBar
└──────────────────────────────┘
```

### Navigation Components
- `NavContainer.tsx` — адаптивная обёртка (Sidebar ↔ BottomBar)
- `Sidebar.tsx` — боковое меню для desktop
- `BottomBar.tsx` — нижняя панель для mobile
- `TopBar.tsx` — sticky header с логотипом, поиском и кнопкой загрузки

### Routes

#### Public (все пользователи)
| Route | Page | Description |
|-------|------|-------------|
| `/` | Home | Лента видео (PublicFeed) |
| `/trending` | Trending | Популярные видео |
| `/explore` | Explore | Поиск, категории, товары |
| `/profile/[id]` | AuthorProfile | Публичный профиль автора |

#### Authenticated (авторизованные)
| Route | Page | Description |
|-------|------|-------------|
| `/profile` | Dashboard | Личный кабинет — статистика |
| `/profile/videos` | MyVideos | Мои видео, управление |
| `/profile/uploads` | Upload | Загрузка нового видео |
| `/profile/saved` | Saved | Сохранённые видео |
| `/profile/settings` | Settings | Настройки аккаунта |

#### Auth
| Route | Page | Description |
|-------|------|-------------|
| `/login` | Login | Вход в аккаунт |
| `/register` | Register | Регистрация |

### User Flow
1. **Гость:** видит `/`, `/trending`, `/explore`, `/login`, `/register`
2. **Авторизованный:** получает полный доступ + Sidebar/BottomBar с пунктами "Мой кабинет"
3. **Автор:** может загружать видео через кнопку "Загрузить" (везде доступна)

## Key Components
- `ErrorBoundary.tsx` — обработка ошибок
- `PublicFeed.tsx` — вертикальная лента (TikTok-style)
- `FeedItem.tsx` — отдельный элемент ленты
- `HlsPlayer.tsx` — HLS видеоплеер
- `SocialActions.tsx` — лайки, сохранения, шар
- `ProductCard.tsx` — карточка товара в видео

## Supabase Integration
- `supabase/server.ts` — server client (SSR)
- `supabase/client.ts` — browser client (SSR with cookies)
- `supabase/setup.sql` — SQL for tables (profiles, videos, products, video_products)
