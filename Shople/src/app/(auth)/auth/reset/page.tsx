import type { Metadata } from 'next'
import Link from 'next/link'
import ResetPasswordForm from '@/components/auth/ResetPasswordForm'

export const metadata: Metadata = {
  title: 'Новый пароль — Shople',
  description: 'Установка нового пароля по ссылке из письма',
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4 bg-[var(--background)]">
      <div className="fixed inset-0 bg-gradient-to-br from-[var(--accent)]/5 via-transparent to-purple-500/5 pointer-events-none" />

      <div className="w-full max-w-md relative z-10 fade-up">
        <div className="text-center mb-10">
          <h1 className="text-5xl font-bold text-white mb-2">Shople</h1>
          <p className="text-white/40 text-sm">Creator Studio</p>
        </div>

        <div className="fade-card p-8">
          <h2 className="text-2xl font-bold text-white mb-2 text-center">Новый пароль</h2>
          <p className="text-sm text-white/45 text-center mb-6">
            Придумайте пароль — прежний перестанет работать
          </p>

          <ResetPasswordForm />
        </div>

        <Link
          href="/login"
          className="block text-center mt-8 text-sm text-white/30 hover:text-white/60 transition-colors"
        >
          ← Ко входу
        </Link>
      </div>
    </main>
  )
}
