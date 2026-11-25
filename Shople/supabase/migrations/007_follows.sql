-- =====================================================
-- Shople — Миграция 007: подписки на авторов
-- =====================================================
-- Аддитивная, идемпотентная.
-- Применение: Supabase Dashboard → SQL Editor → Run.
-- =====================================================

begin;

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, following_id)
);

-- Нельзя подписаться на себя
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'follows_no_self'
      and conrelid = 'public.follows'::regclass
  ) then
    alter table public.follows
      add constraint follows_no_self check (follower_id <> following_id);
  end if;
end $$;

create index if not exists idx_follows_following on public.follows(following_id);
create index if not exists idx_follows_follower  on public.follows(follower_id);

-- RLS
alter table public.follows enable row level security;

-- Публичное чтение (нужно для счётчиков подписчиков)
drop policy if exists "follows_read_public" on public.follows;
create policy "follows_read_public"
  on public.follows for select
  using (true);

-- Подписаться можно только от своего имени
drop policy if exists "follows_insert_own" on public.follows;
create policy "follows_insert_own"
  on public.follows for insert
  to authenticated
  with check (follower_id = auth.uid());

-- Отписаться можно только от своей подписки
drop policy if exists "follows_delete_own" on public.follows;
create policy "follows_delete_own"
  on public.follows for delete
  to authenticated
  using (follower_id = auth.uid());

-- Права
grant select on public.follows to anon, authenticated;
grant insert, delete on public.follows to authenticated;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select policyname, cmd from pg_policies
--    where schemaname = 'public' and tablename = 'follows';
--
-- Должно быть 3 политики: SELECT, INSERT, DELETE.
-- =====================================================
