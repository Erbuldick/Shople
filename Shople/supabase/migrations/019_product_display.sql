-- =====================================================
-- Shople — Миграция 019: данные товара в связке видео ↔ товар
-- =====================================================
-- Причина: товар создавался по одной ссылке, поэтому в каталоге лежала
-- заглушка вида «Ozon · 3555659673», без цены и фото. Карточка товара —
-- главный элемент витрины — выглядела как упавший импорт.
--
-- Поля каталога `products` не трогаем: запись общая для всех видео.
-- Презентационные данные живут в связке `video_products`, где владелец
-- видео и так является хозяином строки.
--
-- Аддитивная и идемпотентная, данные не меняет.
-- =====================================================

begin;

-- -----------------------------------------------------
-- 1. Колонки презентации
-- -----------------------------------------------------
alter table public.video_products
  add column if not exists display_title      text,
  add column if not exists display_price      numeric(12, 2),
  add column if not exists display_image_url  text;

-- -----------------------------------------------------
-- 2. Ограничения значений
-- -----------------------------------------------------
-- Существующие строки содержат null во всех новых колонках, поэтому
-- проверка проходит сразу: NOT VALID здесь не нужен.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'video_products_display_title_len'
  ) then
    alter table public.video_products
      add constraint video_products_display_title_len
      check (display_title is null or char_length(display_title) between 1 and 200);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'video_products_display_price_range'
  ) then
    alter table public.video_products
      add constraint video_products_display_price_range
      check (display_price is null or (display_price >= 0 and display_price < 1000000000));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'video_products_display_image_https'
  ) then
    alter table public.video_products
      add constraint video_products_display_image_https
      check (display_image_url is null or display_image_url ~* '^https://');
  end if;
end $$;

-- -----------------------------------------------------
-- 3. Владелец видео управляет связями своего видео
-- -----------------------------------------------------
-- Миграция 012 закрыла update/delete целиком: автор не мог ни исправить
-- товар, ни отвязать ошибочную ссылку. Возвращаем право на уровне политики.
grant update, delete on public.video_products to authenticated;

drop policy if exists "video_products_update_own" on public.video_products;
create policy "video_products_update_own"
  on public.video_products for update
  to authenticated
  using (
    exists (
      select 1
        from public.videos v
       where v.id = video_products.video_id
         and v.creator_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
        from public.videos v
       where v.id = video_products.video_id
         and v.creator_id = auth.uid()
    )
  );

drop policy if exists "video_products_delete_own" on public.video_products;
create policy "video_products_delete_own"
  on public.video_products for delete
  to authenticated
  using (
    exists (
      select 1
        from public.videos v
       where v.id = video_products.video_id
         and v.creator_id = auth.uid()
    )
  );

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select column_name, data_type from information_schema.columns
--    where table_schema='public' and table_name='video_products'
--    order by ordinal_position;
--
--   select policyname, cmd from pg_policies
--    where schemaname='public' and tablename='video_products';
-- =====================================================
