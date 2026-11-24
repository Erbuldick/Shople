# Модуль 15: Полировка + Деплой

## Цель
Довести продукт до production-ready состояния, провести полировку и деплоить.

### Checklist

#### Адаптив (mobile-first)
- [ ] Лента корректна на всех размерах (320px → 4K)
- [ ] Карточка товара не перекрывает контент на узких экранах
- [ ] Creator Studio адаптивен

#### Accessibility
- [ ] Все кнопки имеют aria-label
- [ ] Навигация с клавиатуры (tabindex, focus-visible)
- [ ] Контрастность текста соответствует WCAG AA
- [ ] Видео имеет aria-describedby с описанием

#### E2E-тесты (Playwright)
- [ ] `tests/e2e/feed.spec.ts` — открытие ленты, скролл
- [ ] `tests/e2e/video.spec.ts` — воспроизведение видео
- [ ] `tests/e2e/product.spec.ts` — клик на «Купить»
- [ ] `tests/e2e/upload.spec.ts` — загрузка видео (auth)

#### Деплой
- **Frontend:** Vercel
  - `vercel deploy --prod`
  - env-переменные в Vercel dashboard
- **Proxy:** Render
  - `render.yaml` для деплоя
  - env-переменные в Render dashboard

#### Финальные проверки
- [ ] `tsc --noEmit` — 0 ошибок
- [ ] `next build` — собирается без ошибок
- [ ] `npm test` — все unit-тесты прошли
- [ ] `npm run test:e2e` — все E2E прошли
- [ ] Lighthouse score > 90 (Performance, Accessibility, Best Practices, SEO)

## Ссылки
- [Vercel Docs](https://vercel.com/docs)
- [Playwright](https://playwright.dev)
