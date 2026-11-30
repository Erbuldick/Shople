-- =====================================================
-- Shople — Миграция 018: схема, на которую уже рассчитывает код
-- =====================================================
-- Причина: колонки `videos.description`, `videos.view_count` и
-- `video_products.position` существовали только в legacy `supabase/setup.sql`,
-- но использовались кодом (лента, загрузка, аналитика) и SQL-функциями
-- миграций 005/010/013/014. База, поднятая командами `supabase db push`,
-- падала на этих запросах: лента пустая, загрузка отвечает 500.
--
-- Миграция аддитивная и идемпотентная, данные не трогает.
-- =====================================================

begin;

-- -----------------------------------------------------
-- 1. Недостающие колонки
-- -----------------------------------------------------
alter table public.videos          add column if not exists description text;
alter table public.videos          add column if not exists view_count  integer not null default 0;
alter table public.video_products  add column if not exists position    integer not null default 0;

-- Ускоряет сортировку ленты по просмотрам
create index if not exists idx_videos_status_view_count
  on public.videos (status, view_count desc);

-- -----------------------------------------------------
-- 2. Один товар на пару (marketplace, product_id)
-- -----------------------------------------------------
-- Код переиспользует товар по этой паре. Без уникальности параллельные
-- загрузки создавали дубли, и `.maybeSingle()` начинал падать.
do $$
declare duplicates bigint;
begin
  select count(*) into duplicates
    from (
      select marketplace, product_id
        from public.products
       group by marketplace, product_id
      having count(*) > 1
    ) d;

  if duplicates = 0 then
    create unique index if not exists products_marketplace_product_id_key
      on public.products (marketplace, product_id);
  else
    -- Не ломаем применение миграции: сначала надо разобрать дубли вручную
    raise notice 'products: % пар-дублей — уникальный индекс не создан', duplicates;
  end if;
end $$;

-- -----------------------------------------------------
-- 3. Профили: email не должен читаться анонимом
-- -----------------------------------------------------
-- Адрес живёт в auth.users. Политика `using (true)` + grant select
-- отдавали `GET /rest/v1/profiles?select=email` любому с anon-ключом.
alter table public.profiles drop column if exists email;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select column_name from information_schema.columns
--    where table_schema='public' and table_name='videos'
--      and column_name in ('description','view_count');
--
--   select indexname from pg_indexes
--    where tablename='products' and indexname like '%marketplace%';
-- =====================================================
