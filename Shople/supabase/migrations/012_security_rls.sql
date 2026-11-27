-- =====================================================
-- Shople — Миграция 012: RLS для profiles / products / video_products
-- =====================================================
-- Закрывает критическую дыру: у этих трёх таблиц RLS не был включён,
-- поэтому любой авторизованный пользователь мог менять чужие профили,
-- удалять товары и отвязывать товары от чужих видео.
-- Идемпотентно.
-- =====================================================

begin;

-- -----------------------------------------------------
-- 1. Включаем RLS
-- -----------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.products       enable row level security;
alter table public.video_products enable row level security;

-- -----------------------------------------------------
-- 2. profiles: читают все, меняет только владелец
-- -----------------------------------------------------
drop policy if exists "profiles_read_all" on public.profiles;
create policy "profiles_read_all"
  on public.profiles for select
  using (true);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

-- Удалять профиль через API нельзя (только через админку)
revoke delete on public.profiles from authenticated;

-- -----------------------------------------------------
-- 3. products: читают все, создают авторизованные;
--    менять и удалять нельзя (референсные данные)
-- -----------------------------------------------------
drop policy if exists "products_read" on public.products;
create policy "products_read"
  on public.products for select
  using (true);

drop policy if exists "Auth users insert products" on public.products;
create policy "Auth users insert products"
  on public.products for insert
  to authenticated
  with check (auth.uid() is not null);

revoke update, delete on public.products from authenticated;

-- -----------------------------------------------------
-- 4. video_products: связывать можно только к своему видео
-- -----------------------------------------------------
drop policy if exists "video_products_read" on public.video_products;
create policy "video_products_read"
  on public.video_products for select
  using (true);

drop policy if exists "Auth users insert video_products" on public.video_products;
drop policy if exists "video_products_insert_own" on public.video_products;
create policy "video_products_insert_own"
  on public.video_products for insert
  to authenticated
  with check (
    exists (
      select 1
        from public.videos v
       where v.id = video_products.video_id
         and v.creator_id = auth.uid()
    )
  );

revoke update, delete on public.video_products from authenticated;

-- -----------------------------------------------------
-- 5. video_events: не даём писать произвольные типы событий
-- -----------------------------------------------------
alter table public.video_events
  drop constraint if exists video_events_type_check;

alter table public.video_events
  add constraint video_events_type_check
  check (event_type in (
    'video_started',
    'video_completed',
    'product_clicked',
    'video_liked',
    'video_saved',
    'video_shared'
  ));

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--   select tablename, rowsecurity from pg_tables
--    where schemaname = 'public' order by tablename;
-- =====================================================
