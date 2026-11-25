# Спек №5: Тесты и стабилизация

> **ID:** 0005
> **Slug:** tests-stability
> **Статус:** done ✅ (реализован 25.11.2026)
> **Ветка:** `feat/tests-stability`

---

## 1. Цель

Закрыть фазу 5 устава (тесты и ревью): ввести автотесты, чтобы регрессии ловились автоматически, а не руками на приёмке. За сегодня на приёмке найдено 3 бага ленты + 7 дефектов загрузки — ни один не мог быть пойман до ручного клика.

Второй блок — технический долг документации (пункты D9–D10 инвентаризации): устаревшие доки и мёртвые ссылки.

---

## 2. Состояние

| Компонент | Статус |
|---|---|
| `vitest` | ❌ не установлен |
| `npm test` | ❌ скрипта нет |
| `harness/tests/index.ts` | ⚠️ пустой каркас с `@ts-ignore` |
| `harness/harness-config.json` | ⚠️ ссылается на 16 несуществующих файлов |
| `mcp/mcp-config.json` | ⚠️ ссылается на несуществующие `vdohide-server.js`, `mobzio-server.js` |
| `.env.local.example` | ❌ отсутствует (README ссылается) |
| `rules/workflow.md` | ⚠️ «5 таблиц», `react-vertical-feed`, `react-dropzone@^14` — всё неверно |

---

## 3. Scope

### Must-have

1. **Vitest + Testing Library** установлены и настроены (`vitest.config.ts`, jsdom, alias `@ → src`).
2. **Скрипты:** `npm test`, `npm run test:watch`.
3. **Unit-тесты** на чистую логику:
   - `detectMarketplace()` — все 4 маркетплейса + неизвестный + регистр.
   - `extractProductId()` — WB, Ozon, Яндекс, Kaspi.
   - `formatFileSize()`, `formatPrice()` (если введём как утилиты).
4. **Компонентные тесты** (Testing Library):
   - `SocialActions` — рендер счётчиков, клик вызывает `onLike`, защита от двойного клика.
   - `PublicFeed` — пустое состояние рендерит призыв загрузить.
   - `EridBanner` — рендерит токен.
5. **Актуализация документации:**
   - `rules/workflow.md` — 7 таблиц, кастомная лента, актуальные версии, команды тестов.
   - `README.md` — структура, тесты, `.env.local.example`.
   - `.env.local.example` — создать.
6. **Мёртвые ссылки:**
   - `harness/harness-config.json` — привести к реальным файлам тестов.
   - `mcp/mcp-config.json` — пометить серверы как «планируемые» или убрать несуществующие пути.
7. **Зелёный прогон:** `npm test`, `tsc --noEmit`, `npm run build`.

### Won't-have

8. **E2E Playwright** — отложено отдельно: требует скачивания браузеров (~150 МБ) и реального Supabase-окружения; вернёмся после VdoHide-спека.
9. Покрытие 80% (заявлено в harness-config) — реалистично только на чистых утилитах; компоненты покрываем ключевыми сценариями.

---

## 4. Acceptance-критерии

**E1.** `npm test` запускается и все тесты зелёные.
**E2.** `detectMarketplace` — тесты на `wildberries.ru` → `wb`, `ozon.ru` → `ozon`, `market.yandex.ru` → `yandex`, `kaspi.kz` → `kaspi`, неизвестный → `wb` (fallback).
**E3.** `extractProductId` — WB `/catalog/12345678/detail.aspx` → `12345678`.
**E4.** `SocialActions` — клик по лайку вызывает колбэк ровно один раз (debounce).
**E5.** `PublicFeed` — при `items=[]` рендерит пустое состояние.
**E6.** `npm run build` и `tsc --noEmit` — без ошибок.
**E7.** Документация не содержит ложных фактов: таблиц «5» → «7», `react-vertical-feed` → кастомная лента, версии актуальны.
**E8.** Ни одна ссылка в `harness/`, `mcp/`, README не ведёт на несуществующий файл.

---

## 5. План

1. Установить devDependencies: `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/dom`.
2. Создать `vitest.config.ts` + `src/test/setup.ts`.
3. Вынести `detectMarketplace`/`extractProductId` из `api/upload/route.ts` в `src/lib/marketplace.ts` (чистые функции, тестируемые); обновить импорт в роуте.
4. Написать тесты (утилиты + 3 компонента).
5. Актуализировать доки и конфиги.
6. Прогнать `npm test`, `tsc`, `build`.

---

## 6. Риски

| Риск | Митигация |
|---|---|
| `next/image`, `next/navigation` ломают jsdom-тесты | мокать в `setup.ts` |
| React 19 + Testing Library совместимость | использовать `@testing-library/react@^16` |
| Тесты компонентов с Supabase-импортами | тестировать презентационные компоненты с пропсами, без сетевых вызовов |
| Установка зависимостей в песочнице (EPERM) | запускать с расширенными правами |

---

## 7. Результат (25.11.2026)

| Критерий | Статус |
|---|---|
| E1 `npm test` зелёный | ✅ 29 тестов, 4 файла |
| E2 `detectMarketplace` | ✅ 7 тестов, включая регрессию «не возвращает aliexpress» |
| E3 `extractProductId` | ✅ 6 тестов на 4 маркетплейса |
| E4 `SocialActions` debounce | ✅ двойной/тройной клик → 1 вызов |
| E5 `PublicFeed` пустое состояние | ✅ |
| E6 `build` + `tsc` | ✅ exit 0 |
| E7 Доки актуализированы | ✅ `rules/workflow.md`, README, harness-config, mcp-config |
| E8 Мёртвые ссылки | ✅ MCP-серверы помечены как planned, harness-config → реальные пути, создан `.env.local.example` |

**Файлы:**
- `vitest.config.ts`, `src/test/setup.ts` (моки Next/Image, navigation, font, hls.js)
- `src/lib/marketplace.ts` (+ тесты) — чистая логика вынесена из route handler
- `src/components/social/SocialActions.test.tsx`, `src/components/player/PublicFeed.test.tsx`, `src/components/ui/EridBanner.test.tsx`
- `package.json` — скрипты `test`, `test:watch`
- `harness/harness-config.json` — приведён к реальности
- `mcp/mcp-config.json` — пустой с пометкой planned
- `.env.local.example` — создан
- `rules/workflow.md`, `README.md` — актуализированы

**Отложено:** E2E Playwright (нужны браузеры + стабильное окружение) — кандидат в следующий спек.