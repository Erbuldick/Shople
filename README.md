# Shople — видеомаркетплейс

Короткие вертикальные видео с товарами маркетплейсов: смотришь — покупаешь.

Этот репозиторий — монорепозиторий: приложение живёт в [`Shople/`](Shople/),
а blueprint для деплоя на Render — в корне.

## Структура

```
pet-project-3/
├── Shople/            # приложение (Next.js 15, React 19, Supabase, Cloudflare R2)
│   ├── src/
│   ├── supabase/migrations/
│   ├── e2e/
│   └── docs/
├── render.yaml        # Render: rootDir=Shople, web-сервис
└── .github/workflows/ # CI: типы, линт, тесты, покрытие, сборка
```

## Быстрый старт

```bash
cd Shople
npm ci
cp .env.local.example .env.local   # заполнить Supabase-переменные
npm run dev                        # http://localhost:3000
```

Полная документация — **[Shople/README.md](Shople/README.md)**: архитектура,
возможности, HTTP API, схема данных, переменные окружения, тесты, деплой.

## Куда смотреть

| Вопрос | Файл |
|---|---|
| Что это и как запустить | [`Shople/README.md`](Shople/README.md) |
| Где проект сейчас | [`Shople/docs/process/status.md`](Shople/docs/process/status.md) |
| План и приоритеты | [`Shople/docs/process/roadmap.md`](Shople/docs/process/roadmap.md) |
| Как работать и коммитить | [`Shople/docs/process/rules.md`](Shople/docs/process/rules.md) |
| Деплой и переменные | [`Shople/docs/DEPLOYMENT.md`](Shople/docs/DEPLOYMENT.md) |
| Спеки по фичам | [`Shople/docs/specs/README.md`](Shople/docs/specs/README.md) |

## Технологии

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind · Supabase
(Postgres + RLS + Auth + Storage) · Cloudflare R2 (видео) · hls.js ·
Vitest · Playwright.

## Лицензия

MIT
