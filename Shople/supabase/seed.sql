-- =====================================================
-- Shople — Тестовые данные (seed)
-- =====================================================
-- ⚠️ ВАЖНО: раньше здесь был внешний URL (test-videos.co),
-- который больше не резолвится → видео не воспроизводилось.
-- Теперь тестовое видео НЕ создаётся: загрузите своё через
-- /profile/uploads — оно попадёт в Supabase Storage и будет работать.
--
-- Этот файл создаёт только товар — для проверки карточки товара в ленте.
-- Запускать после миграций 002–006.
-- =====================================================

insert into public.products (id, marketplace, product_id, title, price, currency, image_url, deeplink)
values (
  '00000000-0000-0000-0000-000000000001',
  'wb',
  '12345678',
  'Тестовый товар',
  999.00,
  'RUB',
  null,
  'https://www.wildberries.ru/catalog/12345678/detail.aspx'
)
on conflict (id) do nothing;

-- Свяжите товар с видео после загрузки:
--   insert into public.video_products (video_id, product_id, position)
--   select '<video_id>', '00000000-0000-0000-0000-000000000001', 0
--   on conflict (video_id, product_id) do nothing;
