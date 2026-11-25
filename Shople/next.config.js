/** @type {import('next').NextConfig} */

// Хост Supabase Storage берём из env, чтобы next/image не блокировал
// аватары и превью, загруженные в bucket.
function supabaseHostname() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) return null
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

const supabaseHost = supabaseHostname()

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Убирает предупреждение «multiple lockfiles» (в проекте есть и proxy/)
  outputFileTracingRoot: __dirname,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: 'via.placeholder.com', pathname: '/**' },
      ...(supabaseHost
        ? [{ protocol: 'https', hostname: supabaseHost, pathname: '/**' }]
        : []),
    ],
  },
}

module.exports = nextConfig
