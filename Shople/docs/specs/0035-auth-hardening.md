# Спека 0035 — Защита аккаунта и приложения

> **Статус:** approved (владелец: полный комплекс — MFA опционально, Turnstile, XSS/CSRF, audit log, 01.12.2026)
> **Дата:** 01.12.2026
> **Затрагивает:** auth-маршруты, формы входа/регистрации, middleware, CSP, `video_events`-соседи, настройки профиля

---

## 1. Цель и контекст

Auth был «максимально простым»: пароль от 6 символов, вход напрямую из браузера в
Supabase, лимитов на попытки нет, MFA выключено, leaked-password protection
выключен, CSP с `'unsafe-inline'`, CSRF не проверяется, журнала входов нет.

**Успех:** аккаунт трудно угнать (пароли, лимиты, CAPTCHA, опциональный TOTP),
приложение трудно сломать через поля ввода (валидация и санитизация на сервере,
CSP с nonce, проверка Origin), пользователь видит историю входов и может
разлогинить все устройства.

---

## 2. Пользователи и сценарии

| Роль | Job | Сценарий |
|---|---|---|
| Пользователь | «Меня не взломают» | Пароль ≥10 символов с классами, вход через сервер с лимитом, TOTP в настройках |
| Пользователь | «Я вижу, что происходит» | Настройки → «Безопасность»: последние входы с устройством и IP, «Выйти везде» |
| Пользователь | «Вернуть доступ» | «Забыли пароль» → письмо → новый пароль |
| Атакующий | «Перебрать пароли» | Упирается в 429 после 5 попыток/мин на IP и 10/час на аккаунт |
| Атакующий | «Подсунуть `<script>`» | Поля валидируются и очищаются на сервере, CSP с nonce не даёт выполнить inline-скрипт |
| Атакующий | «CSRF с чужого сайта» | Запрос без совпадающего Origin отклоняется 403 |

---

## 3. Scope

### Must-have (этап A — серверный контур)

1. Санитизация и валидация входа на сервере: email, пароль, текст полей.
2. Политика паролей: ≥10 символов, ≥3 класса, без email-части, без частых паролей, без повторов.
3. `POST /api/auth/login`, `/register`, `/reset` — серверный контур с лимитами и журналом.
4. Rate limit: вход 5/мин на IP и 10/час на email, регистрация 3/час на IP, сброс 3/час.
5. CAPTCHA Turnstile (env-gated): включается ключами, без ключей — пропуск с предупреждением в лог.
6. Таблица `auth_events` + RPC записи; пользователь читает только свои записи.

### Must-have (этап B — браузер)

7. Тот же CSP, но с `nonce` и `strict-dynamic`; статический CSP из `next.config.js` убирается.
8. Проверка Origin для мутирующих API-запросов; `SameSite=Lax` для auth-cookie.
9. Формы входа/регистрации работают через наши маршруты, показывают причины отказа.

### Must-have (этап C — кабинет)

10. Раздел «Безопасность» в настройках: история входов, «Выйти на всех устройствах».
11. Сброс пароля: запрос → письмо → страница установки нового пароля.
12. Опциональный TOTP: включение/выключение в настройках (при включённом MFA в Supabase).

### Should-have

13. Индикатор силы пароля и подсказки на регистрации.

### Won't-have

- Passkeys/WebAuthn (нет поддержки в Supabase Auth).
- WAF/Cloudflare (отдельный слой, не код).
- Обязательный TOTP (снижает конверсию).
- Список активных сессий (Supabase не отдаёт API списка сессий).

---

## 4. Не-цели

- Не меняем модель данных видео/товаров.
- Не переносим ленту и каталог на серверный рендер.

---

## 5. Метрики успеха

- Ни одна форма авторизации не обращается к Supabase напрямую из браузера.
- В `auth_events` есть запись на каждую попытку входа (успешную и нет).
- CSP-нарушений нет ни на одной странице (проверка в браузере, dev и build).
- Тест: 6-я попытка входа за минуту → `429`.

---

## 6. Сущности и схема данных

`supabase/migrations/024_auth_events.sql`:

```sql
create table public.auth_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email_hash text,              -- sha256(lower(email)): PII не храним в открытом виде
  event_type text not null check (event_type in ('login','register','reset','logout')),
  success boolean not null,
  reason text,                  -- bad_credentials | rate_limited | captcha_failed | invalid_input
  ip inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create index on public.auth_events (user_id, created_at desc);
create index on public.auth_events (email_hash, created_at desc);
```

- RLS включён, прямых политик записи нет.
- Запись — только через `security definer` функцию `log_auth_event(...)`,
  `execute` для `anon`/`authenticated`; `user_id` берётся из `auth.uid()`,
  переданное значение игнорируется.
- Чтение — политика `select` для `user_id = auth.uid()`.

---

## 7. API / контракты

### `POST /api/auth/login`

```json
{ "email": "a@b.ru", "password": "…", "captchaToken": "…" }
```

| Код | Когда | Тело |
|---|---|---|
| `200` | вход выполнен | `{ "ok": true }` (cookie сессии выставлены) |
| `400` | невалидные поля | `{ "error": "…", "field": "email" \| "password" }` |
| `401` | неверные данные или неподтверждённый email | `{ "error": "Неверный email или пароль" }` |
| `403` | CAPTCHA не пройдена | `{ "error": "Подтвердите, что вы не робот" }` |
| `429` | лимит | `{ "error": "…", "retryAfter": 42 }` + `Retry-After` |

Аналогично `/register` (201) и `/reset` (200 всегда, без раскрытия существования email).

---

## 8. UI / UX

- Вход: ошибки одной строкой, поле с ошибкой подсвечено, кнопка «Забыли пароль?».
- Регистрация: индикатор силы пароля (слабый/средний/сильный), подсказки правил.
- Настройки → «Безопасность»:
  ```
  Безопасность
  Последние входы            [Выйти на всех устройствах]
  ● Chrome · Windows · 1 дек, 23:14 · Москва
  ● Safari · iPhone · 30 ноя, 09:02
  Двухфакторная аутентификация   [Включить]
  ```
- TOTP: QR-код и секрет, поле кода, «Подтвердить».

---

## 9. Поведение и edge cases

| Случай | Поведение |
|---|---|
| 6-я попытка за минуту | `429`, запись `rate_limited` в журнал |
| Неверный пароль | `401` с общим текстом (не различаем «нет такого email» и «неверный пароль») |
| email не подтверждён | тот же `401` + подсказка про письмо |
| Регистрация существующего email | `200`: письмо отправляется, но ответ не выдаёт существование |
| `<script>` в поле | `400` (email/username) или очистка control-символов и лимит длины (текст) |
| Turnstile не настроен | CAPTCHA пропускается, в серверный лог — однократное предупреждение |
| MFA не включён в Supabase | В настройках подсказка, кнопка возвращает понятную ошибку |
| Reset для несуществующего email | `200`, письмо не уходит, журнал с `success=false` |

---

## 10. Интеграции

Supabase Auth (вход, регистрация, reset, MFA). Cloudflare Turnstile — опционально,
по ключам `TURNSTILE_SECRET_KEY` / `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

---

## 11. Аналитика

Журнал `auth_events` — источник для дашборда безопасности. В `video_events` не пишем.

---

## 12. Безопасность и права

- Пароли не логируются и не пишутся в журнал.
- В журнале нет открытого email — только `sha256`.
- IP берётся из заголовков прокси (`x-forwarded-for`, `cf-connecting-ip`), не из тела.
- `security definer` функция не принимает `user_id` как доверенное значение.
- CSP: `script-src 'self' 'nonce-…' 'strict-dynamic'`, без `'unsafe-inline'`.
- CSRF: мутирующие запросы с чужим `Origin` → `403`.
- Прямой вызов Supabase Auth из браузера в наших формах исключён.

---

## 13. Acceptance-критерии

1. **Given** 5 неудачных входов за минуту, **When** шестой, **Then** `429` и запись в журнале.
2. **Given** пароль `123456`, **When** регистрация, **Then** `400` с перечнем требований.
3. **Given** email `a@b.ru<script>`, **When** вход, **Then** `400`, запрос в Supabase не уходит.
4. **Given** успешный вход, **When** настройки, **Then** запись видна в «Последних входах».
5. **Given** любая страница, **When** смотрим консоль, **Then** нет CSP-нарушений.
6. **Given** POST с `Origin: https://evil.com`, **Then** `403`.
7. `tsc`, `lint`, `test`, `build` — зелёные.

---

## 14. План тестов

| Уровень | Файл | Что проверяет |
|---|---|---|
| Unit | `src/lib/security/sanitize.test.ts` | control-символы, лимиты, HTML-детект, email |
| Unit | `src/lib/auth/password.test.ts` | длина, классы, частые пароли, email-часть, сила |
| Unit | `src/lib/security/captcha.test.ts` | нет ключа → пропуск, провал/успех, сеть |
| API | `src/app/api/auth/login/route.test.ts` | 200/400/401/403/429, журнал, IP из заголовка |
| API | `src/app/api/auth/register/route.test.ts` | валидация пароля, дубль email, 201 |
| API | `src/app/api/auth/reset/route.test.ts` | всегда 200, журнал |
| Component | `LoginForm.test.tsx`, `RegisterForm.test.tsx` | уходят на наши маршруты, показывают ошибки |
| E2E | `e2e/auth.spec.ts` | вход через форму, 429 после серии попыток (по возможности мягко) |

---

## 15. Риски и открытые вопросы

| Риск | Смягчение |
|---|---|
| In-memory лимиты не переживают рестарт | документировано (0011), при масштабировании — Redis |
| CSP nonce ломает dev-режим Next | проверка в dev и build, отдельные правила для dev |
| Запись журнала доступна анонимно через RPC | журнал только для чтения своих записей; шум не влияет на безопасность |
| `SameSite` cookie задаёт Supabase | проверяем фактический флаг в браузере, при необходимости дублируем явно |
| TOTP требует включения в дашборде | функциональность опциональна, при выключенном MFA — понятная подсказка |

Открытые вопросы для владельца:
1. Ключи Turnstile (site key + secret key).
2. Включить MFA (TOTP) в Supabase Auth.
3. Включить leaked password protection в Supabase Auth.

---

## 16. Чек-лист готовности

- [x] Разделы заполнены.
- [x] Acceptance-критерии проверяемы.
- [x] Вопросы владельцу выписаны.

---

## 17. Этапы

| Этап | Что | Коммит |
|---|---|---|
| A | санитизация, пароли, auth-маршруты, лимиты, CAPTCHA-хук, журнал | `feat(security): …` |
| B | CSP nonce, проверка Origin, SameSite | `feat(security): …` |
| C | раздел «Безопасность», reset, TOTP | `feat(security): …` |
---

## 18. Результаты реализации (01.12.2026)

### Этап A — серверный контур auth

| Файл | Что |
|---|---|
| `src/lib/security/sanitize.ts` | `isValidEmail`, `sanitizeText`, `stripControlChars`, `looksLikeHtml`, `hasScriptScheme` |
| `src/lib/auth/password.ts` | политика: ≥10 символов, классы, частые пароли, email-часть, повторы, индикатор силы |
| `src/lib/security/captcha.ts` | Turnstile siteverify, env-gated (без ключей — пропуск с предупреждением) |
| `src/lib/api/auth-guard.ts` | `logAuthEvent`, лимиты по IP/email, `clientIp`/`hashEmail` из заголовков |
| `POST /api/auth/login|register|reset` | серверный вход: валидация, лимиты, CAPTCHA, журнал; ответы без раскрытия существования email |
| `supabase/migrations/024_auth_events.sql` | таблица `auth_events` (только INSERT через `security definer`, чтение своих строк), RLS, индексы |

Формы входа/регистрации больше **не обращаются к Supabase напрямую**: они ходят на наши маршруты, поэтому лимиты и журнал работают даже в обход браузера.

### Этап B — CSP nonce, Origin, SameSite

| Файл | Что |
|---|---|
| `src/lib/security/csp.ts` | `buildCsp` (nonce, `strict-dynamic`, без `'unsafe-inline'` в script-src), `generateNonce` |
| `src/lib/security/edge.ts` | `checkRequestOrigin` (Origin + Sec-Fetch-Site), `forbiddenOrigin`, `applySecurityHeaders` |
| `src/middleware.ts` | nonce на каждый документ, Origin-проверка для мутирующих запросов, `sameSite: lax` + `httpOnly` + `secure` для cookie |
| `next.config.js` | убрана статическая CSP (она ставится в middleware), добавлен `interest-cohort=()` в Permissions-Policy |

Проверено curl: чужой Origin → `403`, свой — проходит. Лента и вход живут без CSP-нарушений.

### Этап C — кабинет

| Файл | Что |
|---|---|
| `src/lib/api/auth-events.ts` | чистые типы и форматтеры (устройство по UA, описание события) |
| `src/lib/api/auth-events-data.ts` | `fetchAuthEvents` (серверный, тянет `next/headers`) |
| `GET /api/auth/events` | история текущего пользователя (RLS фильтрует сам) |
| `POST /api/auth/logout-all` | `signOut({ scope: 'global' })` — выход со всех устройств |
| `LoginHistorySection` | «История входов» в настройках + «Выйти на всех устройствах» |
| `/auth/forgot` + `/auth/reset` | запрос письма (без раскрытия существования email) и установка нового пароля (PKCE) |

### Проверено в браузере

| Проверка | Результат |
|---|---|
| CSP на странице | `script-src 'self' 'nonce-…' 'strict-dynamic'`, без unsafe-inline; нарушений нет |
| Origin-защита (curl) | чужой Origin → 403, свой → 200/400 |
| Вход через форму | редирект на /, в журнале «Вход выполнен · Chrome · Windows» |
| Историю видит только владелец | RLS `user_id = auth.uid()` |
| /api/auth/events | события 5 шт., устройство и статус видны |

### Осталось (нужно от владельца)

1. `TURNSTILE_SECRET_KEY` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY` — включится CAPTCHA (сейчас env-gated пропуск).
2. Включить **MFA (TOTP)** и **leaked password protection** в Supabase Auth; кнопка TOTP в настройках появится после включения.
3. Домен для `NEXT_PUBLIC_SITE_URL`/`RENDER_EXTERNAL_URL`: сейчас Origin-список в проде ограничивается этими переменными.

### Метрики

| Показатель | Было | Стало |
|---|---|---|
| Unit-тесты | 797 | **913** (90 файлов) |
| E2E | 44 | (прогон ниже) |
