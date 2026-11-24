import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] text-white p-4">
      <div className="text-center max-w-md fade-up">
        <div className="text-8xl font-bold text-[var(--accent)] mb-4">404</div>
        <h1 className="text-3xl font-bold mb-4">Страница не найдена</h1>
        <p className="text-white/50 mb-8">
          Запрашиваемая страница не существует или была удалена.
        </p>
        <Link href="/" className="fade-button inline-block">
          На главную
        </Link>
      </div>
    </main>
  )
}
