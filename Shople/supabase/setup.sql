-- Таблица профилей пользователей
create table if not exists public.profiles (
  id uuid not null primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  avatar_url text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

-- RLS policies
alter table public.profiles enable row level security;

-- Пользователи могут читать свои профили
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

-- Пользователи могут обновлять свои профили
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Trigger для создания профиля при регистрации
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, new.raw_user_meta_data->>'email', ''),
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do update set
    email = excluded.email,
    display_name = coalesce(excluded.display_name, public.profiles.display_name);
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Таблица видео
create table if not exists public.videos (
  id uuid not null default gen_random_uuid() primary key,
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  hls_url text,
  thumbnail_url text,
  status text not null default 'draft' check (status in ('draft', 'processing', 'published', 'failed')),
  duration_seconds integer default 0,
  view_count integer not null default 0,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

-- Таблица продуктов
create table if not exists public.products (
  id uuid not null default gen_random_uuid() primary key,
  marketplace text not null,
  product_id text not null,
  title text not null,
  price integer,
  currency text default 'RUB',
  image_url text,
  deeplink text,
  created_at timestamp with time zone not null default now(),
  unique(marketplace, product_id)
);

-- Таблица связи видео и продуктов
create table if not exists public.video_products (
  video_id uuid not null references public.videos(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  position integer not null default 0,
  primary key (video_id, product_id)
);

-- Индексы
create index if not exists videos_creator_id_idx on public.videos(creator_id);
create index if not exists videos_status_idx on public.videos(status);
create index if not exists products_marketplace_product_id_idx on public.products(marketplace, product_id);
