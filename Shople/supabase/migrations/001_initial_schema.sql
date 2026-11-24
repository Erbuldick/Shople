-- =====================================================
-- Shople — Initial Database Schema
-- Migration 001
-- =====================================================

-- 1. Enums
CREATE TYPE video_status AS ENUM ('draft', 'processing', 'published', 'rejected');
CREATE TYPE event_type AS ENUM ('video_started', 'video_completed', 'product_clicked');
CREATE TYPE marketplace AS ENUM ('wb', 'ozon', 'yandex', 'kaspi');

-- 2. profiles
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  display_name TEXT,
  avatar_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. videos
CREATE TABLE videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  vdohide_video_id TEXT,
  hls_url TEXT,
  thumbnail_url TEXT,
  status video_status DEFAULT 'draft',
  erid_token TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. products
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  marketplace marketplace NOT NULL,
  product_id TEXT NOT NULL,
  title TEXT NOT NULL,
  price NUMERIC,
  image_url TEXT,
  deeplink TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. video_products (many-to-many)
CREATE TABLE video_products (
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (video_id, product_id)
);

-- 6. video_events (write-only)
CREATE TABLE video_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  event_type event_type NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. video_likes (для социальных функций)
CREATE TABLE video_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(video_id, user_id)
);

-- 8. comments (для комментариев)
CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- Indexes
-- =====================================================
CREATE INDEX idx_videos_creator ON videos(creator_id);
CREATE INDEX idx_videos_status ON videos(status);
CREATE INDEX idx_video_events_video ON video_events(video_id);
CREATE INDEX idx_video_events_type ON video_events(event_type);
CREATE INDEX idx_video_likes_video ON video_likes(video_id);
CREATE INDEX idx_comments_video ON comments(video_id);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

-- 1. profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Пользователь видит только свой профиль (или публичные поля других)
CREATE POLICY "Пользователь видит свой профиль"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

-- Пользователь может обновлять свой профиль
CREATE POLICY "Пользователь обновляет свой профиль"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

-- Любой может создать профиль (при регистрации)
CREATE POLICY "Любой может создать профиль"
  ON profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- 2. videos
ALTER TABLE videos ENABLE ROW LEVEL SECURITY;

-- Публичное чтение только published видео
CREATE POLICY "Публичное чтение published видео"
  ON videos FOR SELECT
  USING (status = 'published');

-- Автор может читать свои видео
CREATE POLICY "Автор читает свои видео"
  ON videos FOR SELECT
  USING (creator_id = auth.uid());

-- Автор может создавать видео
CREATE POLICY "Автор создает видео"
  ON videos FOR INSERT
  WITH CHECK (creator_id = auth.uid());

-- Автор может обновлять свои видео
CREATE POLICY "Автор обновляет свои видео"
  ON videos FOR UPDATE
  USING (creator_id = auth.uid());

-- Автор может удалять свои видео
CREATE POLICY "Автор удаляет свои видео"
  ON videos FOR DELETE
  USING (creator_id = auth.uid());

-- 3. products
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

-- Публичное чтение всех продуктов
CREATE POLICY "Публичное чтение продуктов"
  ON products FOR SELECT
  USING (true);

-- Только авторизованные могут создавать продукты
CREATE POLICY "Авторизованные создают продукты"
  ON products FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- 4. video_products
ALTER TABLE video_products ENABLE ROW LEVEL SECURITY;

-- Публичное чтение связей
CREATE POLICY "Публичное чтение video_products"
  ON video_products FOR SELECT
  USING (true);

-- Только авторизованные могут создавать связи
CREATE POLICY "Авторизованные создают video_products"
  ON video_products FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- 5. video_events (write-only)
ALTER TABLE video_events ENABLE ROW LEVEL SECURITY;

-- Только INSERT, никакого SELECT/UPDATE/DELETE
CREATE POLICY "Публичный INSERT видео событий"
  ON video_events FOR INSERT
  WITH CHECK (true);

-- 6. video_likes
ALTER TABLE video_likes ENABLE ROW LEVEL SECURITY;

-- Публичное чтение лайков
CREATE POLICY "Публичное чтение лайков"
  ON video_likes FOR SELECT
  USING (true);

-- Авторизованные могут ставить/убирать лайки
CREATE POLICY "Авторизованные управляют лайками"
  ON video_likes FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 7. comments
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

-- Публичное чтение комментариев
CREATE POLICY "Публичное чтение комментариев"
  ON comments FOR SELECT
  USING (true);

-- Авторизованные могут создавать комментарии
CREATE POLICY "Авторизованные создают комментарии"
  ON comments FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Авторы могут удалять свои комментарии
CREATE POLICY "Авторы удаляют свои комментарии"
  ON comments FOR DELETE
  USING (user_id = auth.uid());

-- =====================================================
-- Helper Function: update updated_at
-- =====================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger для profiles
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Trigger для videos
CREATE TRIGGER update_videos_updated_at
  BEFORE UPDATE ON videos
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
