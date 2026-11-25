-- =====================================================
-- Shople — Миграция 006: гарантировать INSERT в video_events
-- =====================================================
-- Симптом: POST /rest/v1/video_events → 403
--   "new row violates row-level security policy for table video_events"
-- Причина: RLS включён, но INSERT-политики нет (или потерялась).
-- Таблица остаётся write-only: SELECT/UPDATE/DELETE не разрешаем.
-- Аддитивная, идемпотентная.
-- =====================================================

begin;

alter table public.video_events enable row level security;

-- Пересоздаём INSERT-политику для anon и authenticated
drop policy if exists "Everyone can insert events" on public.video_events;
drop policy if exists "video_events_insert_any" on public.video_events;
drop policy if exists "video_events_insert_public" on public.video_events;

create policy "video_events_insert_public"
  on public.video_events
  for insert
  to anon, authenticated
  with check (true);

-- Явно запрещаем чтение: политик SELECT нет, но подстрахуемся правами
revoke select, update, delete on public.video_events from anon, authenticated;
grant insert on public.video_events to anon, authenticated;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select policyname, cmd, roles
--     from pg_policies
--    where schemaname = 'public' and tablename = 'video_events';
--
-- Должна быть одна политика INSERT (roles: {anon,authenticated}).
--
--   select relrowsecurity from pg_class where relname = 'video_events';
--
-- Должно быть true.
-- =====================================================
