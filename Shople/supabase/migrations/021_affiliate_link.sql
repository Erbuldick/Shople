-- =====================================================
-- Shople — Миграция 021: партнёрская ссылка на товар
-- =====================================================
-- Причина: у провайдера Mobzio нет публичного API товаров, но есть короткие
-- ссылки вида `brand.mobz.site/…`, созданные по обычному URL карточки.
-- Автору нужно место, куда её вставить: канонический `products.deeplink`
-- общий для всех видео и хранит URL маркетплейса, поэтому партнёрская ссылка
-- живёт в связке `video_products` — как и остальные презентационные поля.
--
-- Аддитивная и идемпотентная, данные не меняет.
-- =====================================================

begin;

alter table public.video_products
  add column if not exists display_deeplink text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'video_products_display_deeplink_https'
  ) then
    alter table public.video_products
      add constraint video_products_display_deeplink_https
      check (display_deeplink is null or display_deeplink ~* '^https://');
  end if;
end $$;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select column_name, data_type from information_schema.columns
--    where table_schema='public' and table_name='video_products'
--    order by ordinal_position;
-- =====================================================
