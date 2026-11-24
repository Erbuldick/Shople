-- =====================================================
-- Shople — Каноническая схема БД (миграция 002)
-- =====================================================
-- ВАРИАНТ B: DROP + RECREATE.
-- ⚠️ ВНИМАНИЕ: существующие таблицы будут УДАЛЕНЫ вместе с данными.
--
-- ПЕРЕД ЗАПУСКОМ проверь, есть ли данные — выполни отдельно:
--
--   select 'profiles'       t, count(*) from public.profiles
--   union all select 'videos',         count(*) from public.videos
--   union all select 'products',       count(*) from public.products
--   union all select 'video_products', count(*) from public.video_products;
--
-- Если там не 0 — СТОП, используй аддитивную миграцию (вариант A).
--
-- Применение: Supabase Dashboard → SQL Editor → вставить целиком → Run.
-- Выполняется в транзакции: при ошибке все изменения откатятся.
-- =====================================================

begin;

-- -----------------------------------------------------
-- 0. Удаляем старое (порядок важен из-за FK)
-- -----------------------------------------------------
drop table if exists public.comments        cascade;
drop table if exists public.video_likes     cascade;
drop table if exists public.video_events    cascade;
drop table if exists public.video_products  cascade;
drop table if exists public.products        cascade;
drop table if exists public.videos          cascade;
drop table if exists public.profiles        cascade;

drop type if exists public.event_type   cascade;
drop type if exists public.marketplace  cascade;
drop type if exists public.video_status cascade;

-- -----------------------------------------------------
-- 1. Enum-типы
-- -----------------------------------------------------
create type public.video_status as enum ('draft', 'processing', 'published', 'rejected');
create type public.marketplace  as enum ('wb', 'ozon', 'yandex', 'kaspi');
create type public.event_type   as enum (
  'video_started',
  'video_completed',
  'product_clicked',
  'video_liked',
  'video_saved',
  'video_shared'
);

-- -----------------------------------------------------
-- 2. profiles
--    email НЕ храним: он остаётся в auth.users (приватность).
--    Профиль — публичные данные автора.
-- -----------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url   text,
  bio          text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- -----------------------------------------------------
-- 3. videos
--    creator_id → profiles(id): нужен FK именно на profiles,
--    иначе PostgREST embed `profiles(...)` в ленте не сработает.
-- -----------------------------------------------------
create table public.videos (
  id                uuid primary key default gen_random_uuid(),
  creator_id        uuid not null references public.profiles(id) on delete cascade,
  title             text not null,
  description       text,
  vdohide_video_id  text,
  hls_url           text,
  thumbnail_url     text,
  status            public.video_status not null default 'draft',
  erid_token        text,
  duration_seconds  integer not null default 0,
  view_count        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- -----------------------------------------------------
-- 4. products
-- -----------------------------------------------------
create table public.products (
  id          uuid primary key default gen_random_uuid(),
  marketplace public.marketplace not null,
  product_id  text not null,
  title       text not null,
  price       numeric(12, 2),
  currency    text not null default 'RUB',
  image_url   text,
  deeplink    text,
  created_at  timestamptz not null default now(),
  unique (marketplace, product_id)
);

-- -----------------------------------------------------
-- 5. video_products (m2m)
-- -----------------------------------------------------
create table public.video_products (
  video_id   uuid not null references public.videos(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  position   integer not null default 0,
  primary key (video_id, product_id)
);

-- -----------------------------------------------------
-- 6. video_events (write-only аналитика)
--    user_id намеренно отсутствует: события анонимны.
-- -----------------------------------------------------
create table public.video_events (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  event_type public.event_type not null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------
-- 7. video_likes
-- -----------------------------------------------------
create table public.video_likes (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (video_id, user_id)
);

-- -----------------------------------------------------
-- 8. comments
-- -----------------------------------------------------
create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  text       text not null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------
-- 9. Индексы
-- -----------------------------------------------------
create index idx_videos_creator    on public.videos(creator_id);
create index idx_videos_status     on public.videos(status);
create index idx_videos_created_at on public.videos(created_at desc);
create index idx_events_video      on public.video_events(video_id);
create index idx_events_type       on public.video_events(event_type);
create index idx_likes_video       on public.video_likes(video_id);
create index idx_comments_video    on public.comments(video_id);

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

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.update_updated_at_column();

create trigger trg_videos_updated_at
  before update on public.videos
  for each row execute function public.update_updated_at_column();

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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------
-- 12. RLS
-- -----------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.videos         enable row level security;
alter table public.products       enable row level security;
alter table public.video_products enable row level security;
alter table public.video_events   enable row level security;
alter table public.video_likes    enable row level security;
alter table public.comments       enable row level security;

-- profiles: публичное чтение (только публичные поля), правка — только своя
create policy "profiles_select_public"
  on public.profiles for select
  using (true);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- videos: публично только published; автор видит и правит свои
create policy "videos_select_published"
  on public.videos for select
  using (status = 'published');

create policy "videos_select_own"
  on public.videos for select
  using (creator_id = auth.uid());

create policy "videos_insert_own"
  on public.videos for insert
  with check (creator_id = auth.uid());

create policy "videos_update_own"
  on public.videos for update
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid());

create policy "videos_delete_own"
  on public.videos for delete
  using (creator_id = auth.uid());

-- products: публичное чтение, создание — авторизованным
create policy "products_select_public"
  on public.products for select
  using (true);

create policy "products_insert_auth"
  on public.products for insert
  with check (auth.uid() is not null);

-- video_products: публичное чтение, создание — авторизованным
create policy "video_products_select_public"
  on public.video_products for select
  using (true);

create policy "video_products_insert_auth"
  on public.video_products for insert
  with check (auth.uid() is not null);

-- video_events: только INSERT (write-only), SELECT заблокирован
create policy "video_events_insert_any"
  on public.video_events for insert
  with check (true);

-- video_likes: чтение публичное, изменение — только свои
create policy "video_likes_select_public"
  on public.video_likes for select
  using (true);

create policy "video_likes_insert_own"
  on public.video_likes for insert
  with check (user_id = auth.uid());

create policy "video_likes_delete_own"
  on public.video_likes for delete
  using (user_id = auth.uid());

-- comments: чтение публичное, создание — своё, удаление — своё
create policy "comments_select_public"
  on public.comments for select
  using (true);

create policy "comments_insert_own"
  on public.comments for insert
  with check (user_id = auth.uid());

create policy "comments_delete_own"
  on public.comments for delete
  using (user_id = auth.uid());

-- -----------------------------------------------------
-- 13. Права доступа (после DROP их нужно вернуть)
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
-- Проверка после применения (выполни отдельно):
--
--   -- 1) все 7 таблиц на месте
--   select table_name from information_schema.tables
--    where table_schema = 'public' order by table_name;
--
--   -- 2) enum-значения
--   select t.typname, e.enumlabel
--     from pg_type t join pg_enum e on e.enumtypid = t.oid
--    where t.typname in ('video_status','marketplace','event_type')
--    order by t.typname, e.enumsortorder;
--
--   -- 3) RLS включён
--   select relname, relrowsecurity from pg_class
--    where relname in ('profiles','videos','products','video_products',
--                      'video_events','video_likes','comments');
-- =====================================================
