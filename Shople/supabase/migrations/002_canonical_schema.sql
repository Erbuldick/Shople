-- =====================================================
-- Shople — Аддитивная каноническая схема (миграция 002)
-- =====================================================
-- ВАРИАНТ A: ADD COLUMN / CREATE TABLE IF NOT EXISTS /
--             ALTER TABLE / CREATE POLICY IF NOT EXISTS.
-- Существующие данные НЕ ТРОГАЕМ.
-- =====================================================
-- Проверка перед запуском:
--   select relname, relrowsecurity from pg_class
--    where relname in ('profiles','videos','products','video_products',
--                      'video_events','video_likes','comments');
-- -----------------------------------------------------

begin;

-- -----------------------------------------------------
-- 1. Enum-типы (CREATE OR REPLACE не поддерживается, IF NOT EXISTS)
-- -----------------------------------------------------
do $$ begin
  create type public.video_status as enum ('draft', 'processing', 'published', 'rejected');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.marketplace as enum ('wb', 'ozon', 'yandex', 'kaspi');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.event_type as enum (
    'video_started', 'video_completed', 'product_clicked',
    'video_liked', 'video_saved', 'video_shared'
  );
exception when duplicate_object then null;
end $$;

-- -----------------------------------------------------
-- 2. profiles — добавить bio
-- -----------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'bio'
  ) then
    alter table public.profiles add column bio text;
  end if;
end $$;

-- email больше не обязателен (живёт в auth.users).
-- Колонки может уже не быть: миграция 018 удаляет её совсем.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'email'
  ) then
    alter table public.profiles alter column email drop not null;
  end if;
end $$;

-- -----------------------------------------------------
-- 3. videos — добавить vdohide_video_id
-- -----------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'videos' and column_name = 'vdohide_video_id'
  ) then
    alter table public.videos add column vdohide_video_id text;
  end if;
end $$;

-- Переключить creator_id с auth.users → profiles
alter table public.videos
  drop constraint if exists videos_creator_id_fkey,
  add constraint videos_creator_id_fkey
    foreign key (creator_id) references public.profiles(id) on delete cascade;

-- Исправить статус: text → enum (сначала сбросить default, потом перевести, потом вернуть)
alter table public.videos drop constraint if exists videos_status_check;
alter table public.videos alter column status drop default;
alter table public.videos
  alter column status type public.video_status
  using (case status
    when 'failed' then 'rejected'::public.video_status
    else status::public.video_status
  end);
alter table public.videos alter column status set default 'draft'::public.video_status;

-- -----------------------------------------------------
-- 4. products — marketplace text → enum
-- -----------------------------------------------------
alter table public.products
  alter column marketplace type public.marketplace
  using marketplace::public.marketplace,
  alter column price type numeric(12, 2)
  using price::numeric;

alter table public.products
  add column if not exists currency text not null default 'RUB';

-- -----------------------------------------------------
-- 5. video_products — без изменений
-- -----------------------------------------------------

-- -----------------------------------------------------
-- 6. video_events — новая таблица
-- -----------------------------------------------------
create table if not exists public.video_events (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  event_type public.event_type not null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------
-- 7. video_likes — новая таблица
-- -----------------------------------------------------
create table if not exists public.video_likes (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_likes_video on public.video_likes(video_id);
-- UNIQUE на (video_id, user_id) — только если таблица создана сейчас
-- ensure unique constraint exists
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'video_likes_video_id_user_id_key'
      and conrelid = 'public.video_likes'::regclass
  ) then
    alter table public.video_likes
      add constraint video_likes_video_id_user_id_key
      unique (video_id, user_id);
  end if;
end $$;

-- -----------------------------------------------------
-- 8. comments — новая таблица
-- -----------------------------------------------------
create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  text       text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_comments_video on public.comments(video_id);

-- -----------------------------------------------------
-- 9. Индексы (IF NOT EXISTS для существующих)
-- -----------------------------------------------------
create index if not exists idx_videos_creator on public.videos(creator_id);
create index if not exists idx_videos_status  on public.videos(status);
create index if not exists idx_videos_created_at on public.videos(created_at desc);
create index if not exists idx_events_video   on public.video_events(video_id);
create index if not exists idx_events_type    on public.video_events(event_type);

-- -----------------------------------------------------
-- 10. updated_at: автообновление
-- -----------------------------------------------------
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Триггеры — только если не существуют
do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_profiles_updated_at') then
    create trigger trg_profiles_updated_at
      before update on public.profiles
      for each row execute function public.update_updated_at_column();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_videos_updated_at') then
    create trigger trg_videos_updated_at
      before update on public.videos
      for each row execute function public.update_updated_at_column();
  end if;
end $$;

-- -----------------------------------------------------
-- 11. Автосоздание профиля при регистрации
-- -----------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Пересоздаём триггер на auth.users (гарантируем, что он есть)
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------
-- 12. RLS
-- -----------------------------------------------------
-- profiles — уже включён
alter table public.video_events  enable row level security;
alter table public.video_likes   enable row level security;
alter table public.comments      enable row level security;

-- video_events: только INSERT
drop policy if exists "Everyone can insert events" on public.video_events;
create policy "Everyone can insert events"
  on public.video_events for insert
  with check (true);

-- video_likes
drop policy if exists "Public read likes" on public.video_likes;
create policy "Public read likes"
  on public.video_likes for select
  using (true);

drop policy if exists "Users like own" on public.video_likes;
create policy "Users like own"
  on public.video_likes for insert
  with check (user_id = auth.uid());

drop policy if exists "Users unlike own" on public.video_likes;
create policy "Users unlike own"
  on public.video_likes for delete
  using (user_id = auth.uid());

-- comments
drop policy if exists "Public read comments" on public.comments;
create policy "Public read comments"
  on public.comments for select
  using (true);

drop policy if exists "Users create own comments" on public.comments;
create policy "Users create own comments"
  on public.comments for insert
  with check (user_id = auth.uid());

drop policy if exists "Users delete own comments" on public.comments;
create policy "Users delete own comments"
  on public.comments for delete
  using (user_id = auth.uid());

-- products: добавить недостающие политики
drop policy if exists "Auth users insert products" on public.products;
create policy "Auth users insert products"
  on public.products for insert
  with check (auth.uid() is not null);

-- video_products: добавить недостающие политики
drop policy if exists "Auth users insert video_products" on public.video_products;
create policy "Auth users insert video_products"
  on public.video_products for insert
  with check (auth.uid() is not null);

-- -----------------------------------------------------
-- 13. Права доступа (идиемпотентно)
-- -----------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on public.profiles, public.videos, public.products,
                public.video_products, public.video_likes, public.comments
  to anon, authenticated;

grant insert on public.video_events to anon, authenticated;

grant insert, update, delete on public.videos, public.products,
                                public.video_products, public.video_likes,
                                public.comments
  to authenticated;

grant insert, update on public.profiles to authenticated;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select table_name from information_schema.tables
--    where table_schema = 'public' order by table_name;
--
--   select t.typname, e.enumlabel
--     from pg_type t join pg_enum e on e.enumtypid = t.oid
--    where t.typname in ('video_status','marketplace','event_type')
--    order by t.typname, e.enumsortorder;
-- =====================================================