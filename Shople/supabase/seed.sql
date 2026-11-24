-- =====================================================
-- Shople — Тестовые данные (seed)
-- =====================================================
-- ВНИМАНИЕ: запускать ПОСЛЕ миграции 002 + 003.
-- Для существующих пользователей создай профиль вручную:
--   insert into profiles (id) values ('<user-id-here>');
-- =====================================================

-- 1. Создаём профиль автора (используй ID своего пользователя)
--    Замени USER_UUID на свой auth.users().id
-- insert into public.profiles (id, display_name, avatar_url)
-- values ('USER_UUID', 'Test Author', null)
-- on conflict (id) do nothing;

-- 2. Создаём товар
insert into public.products (id, marketplace, product_id, title, price, currency, image_url, deeplink)
values (
  '00000000-0000-0000-0000-000000000001',
  'wb',
  '12345678',
  'Тестовый товар',
  999.00,
  'RUB',
  'https://via.placeholder.com/200x200?text=Product',
  'https://www.wildberries.ru/catalog/12345678/detail.aspx'
)
on conflict (id) do nothing;

-- 3. Создаём видео (HLS-ссылку оставляем заглушкой)
insert into public.videos (id, creator_id, title, description, hls_url, thumbnail_url, status, erid_token, duration_seconds, view_count)
values (
  '00000000-0000-0000-0000-000000000010',
  'USER_UUID',  -- ← замени на свой user_id!
  'Тестовое видео',
  'Описание тестового видео для отладки ленты',
  'https://test-videos.co/video/mp4/720/big_buck_bunny_720p_1mb.mp4',
  'https://via.placeholder.com/720x1280?text=Video',
  'published',
  'ERID-тестовый-токен',
  32,
  150
)
on conflict (id) do nothing;

-- 4. Связываем видео с товаром
insert into public.video_products (video_id, product_id, position)
values (
  '00000000-0000-0000-0000-000000000010',
  '00000000-0000-0000-0000-000000000001',
  0
)
on conflict (video_id, product_id) do nothing;