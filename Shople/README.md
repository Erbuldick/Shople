# 📱 Shople — Shoppable Video Marketplace

[![CI](https://github.com/Erbuldick/Shople/actions/workflows/ci.yml/badge.svg)](https://github.com/Erbuldick/Shople/actions/workflows/ci.yml)

Video-first marketplace where each short vertical video (9:16) is linked to a marketplace product. Users watch videos → see product cards → click "Buy" → opens product in marketplace app (WB/Ozon/Yandex Market/Kaspi).

## 🧭 С чего начать (для агента и для человека)

| Что | Файл |
|---|---|
| Инструкция для агента, запреты, проверки | [`AGENTS.md`](AGENTS.md) |
| Где мы сейчас | [`docs/process/status.md`](docs/process/status.md) |
| План и приоритеты | [`docs/process/roadmap.md`](docs/process/roadmap.md) |
| Правила работы, гейты, коммиты | [`docs/process/rules.md`](docs/process/rules.md) |
| Индекс спек | [`docs/specs/README.md`](docs/specs/README.md) |

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn
- Supabase account (free tier)

### Installation
```bash
# Clone repository
git clone https://github.com/YOUR_USERNAME/shople.git
cd shople

# Install dependencies
npm install

# Set up environment variables
cp .env.local.example .env.local
# Edit .env.local with your Supabase credentials

# Run development server
npm run dev
```

Visit http://localhost:3000

## 📁 Project Structure

```
Shople/
├── src/
│   ├── app/                    # Next.js App Router pages
│   │   ├── (auth)/             # Login & Register
│   │   ├── creatorstudio/      # Admin dashboard
│   │   ├── profile/[id]/       # Author profiles
│   │   └── page.tsx            # Public feed
│   ├── components/             # React components
│   │   ├── auth/               # Login/Register forms
│   │   ├── player/             # HLS player & feed
│   │   ├── product/            # Product cards
│   │   ├── social/             # Likes, saves, share
│   │   ├── upload/             # Video upload UI
│   │   └── ui/                 # Erid banner, etc.
│   ├── lib/                    # Utilities
│   │   ├── supabase/           # DB client
│   │   ├── analytics.ts        # Event tracking
│   │   └── mobzio.ts           # Deeplink generation
│   ├── hooks/                  # Custom React hooks
│   └── types/                  # TypeScript interfaces
├── proxy/                      # Node.js proxy for VdoHide
│   └── src/index.ts            # Express server
├── supabase/
│   └── migrations/             # Database migrations
├── docs/
│   ├── DEPLOYMENT.md           # Deployment guide
│   └── ideas/                  # Product ideas
└── harness/                    # Testing framework
```

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | Next.js 15, React 19, TypeScript |
| **Styling** | Tailwind CSS (dark theme) |
| **Video Player** | hls.js + native <video> |
| **Feed** | Custom snap-scroll with IntersectionObserver |
| **Database** | Supabase (PostgreSQL) |
| **Auth** | Supabase Auth (email/password) |
| **Video Hosting** | VdoHide (HLS CDN) |
| **Proxy** | Node.js + Express (on Render) |
| **Deeplinks** | Mobzio (WB/Ozon/Yandex/Kaspi) |
| **Deployment** | Vercel (frontend) + Render (proxy) |

## 📋 Features

### Public Feed
- Fullscreen vertical videos (9:16)
- Snap-scroll navigation
- Auto-play on visible, pause when hidden
- HLS video streaming from VdoHide
- Product cards: photo, name, price, marketplace, "Buy" button
- Social actions: likes, saves, share
- erid advertisement marking
- Clean screen mode (hide UI on tap)

### Creator Studio
- Dashboard with stats (views, clicks, conversion)
- Video library with status badges
- Drag-and-drop video upload
- Product linking (WB/Ozon/Yandex/Kaspi) with optional name, price and photo
- Product editing and unlinking after publish
- Progress tracking for uploads

### Author Profiles
- Profile page with avatar, bio, stats
- Video grid per author
- Public profile sharing

### Analytics
- Write-only event tracking (video_started, video_completed, product_clicked)
- Privacy-first: no user data stored
- Real-time stats in Creator Studio

## 🔐 Environment Variables

### Frontend (.env.local)
```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_PROXY_URL=https://shople-proxy.onrender.com
```

### Proxy (.env)
```env
VDOHIDE_API_KEY=your-vdohide-key
VDOHIDE_API_URL=https://api.vdohide.com
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_KEY=your-service-role-key
PORT=10000
```

## 🚀 Deployment

See [DEPLOYMENT.md](./docs/DEPLOYMENT.md) for detailed instructions.

### Quick Deploy
```bash
# Frontend → Vercel
vercel deploy --prod

# Proxy → Render
# Configure in Render dashboard
```

## 📊 Database Schema

```sql
profiles              -- User profiles
videos                -- Video metadata + status
products              -- Marketplace products
video_products        -- Many-to-many relationship
video_events          -- Write-only analytics
video_likes           -- User likes
comments              -- Video comments
```

## 🧪 Development Scripts

```bash
npm run dev          # Start dev server (http://localhost:3000)
npm run dev:clean    # Same, but wipes .next first
npm run build        # Production build
npm run start        # Start production server
npm run clean        # Remove .next and .next-e2e
npm run lint         # ESLint
npm run type-check   # TypeScript check
npm test             # Unit tests (Vitest)
npm run test:watch   # Unit tests in watch mode
npm run test:e2e     # Playwright (own dev server on :3100, own .next-e2e)
```

> **Не запускайте `npm run build` при работающем `npm run dev`.** Обе команды
> пишут в `.next`, и смешанные артефакты дают ошибку вида
> `ENOENT … .next/server/pages/_document.js`. Если это случилось: остановите
> dev, выполните `npm run clean`, запустите `npm run dev` заново.
> E2E от этого защищён: Playwright поднимает сервер с `NEXT_DIST_DIR=.next-e2e`.

## 📊 Database Schema

```sql
profiles              -- Публичные профили авторов
videos                -- Видео: hls_url, статус, erid, view_count
products              -- Товары маркетплейсов (enum marketplace)
video_products        -- Связь видео ↔ товар (m2m)
video_events          -- Write-only аналитика
video_likes           -- Лайки
video_saves           -- Сохранения в закладки
comments              -- Комментарии
```

Миграции лежат в `supabase/migrations/` (001–004) и применяются вручную в Supabase → SQL Editor.

## 📚 Документация процесса

- `docs/process/AI-DLC-SDD.md` — устав процесса (фазы, гейты, роли).
- `docs/process/status.md` — текущее состояние и следующий шаг.
- `docs/specs/` — спеки (0001 лента, 0002 загрузка, 0003 VdoHide, 0004 комментарии, 0005 тесты, 0021 лента-панель, 0022 товар).
- `docs/decisions/` — ADR с принятыми решениями.

- [x] Basic video feed
- [x] Creator Studio
- [x] Product cards with deeplinks
- [x] Analytics tracking
- [x] Author profiles
- [ ] AI product recognition from videos
- [ ] Mobile apps (React Native)
- [ ] Push notifications
- [ ] Multi-language support
- [ ] Advanced analytics dashboard
- [ ] A/B testing for product placement

## 📄 License

MIT

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Make changes
4. Submit pull request

## 📞 Support

For questions or issues, open a GitHub issue.
