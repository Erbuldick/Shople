import type { Metadata } from "next";
import LoginForm from "@/components/auth/LoginForm";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Вход — Shople",
  description: "Авторизация в Creator Studio",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4 bg-[var(--background)]">
      {/* Мягкий градиент на фоне */}
      <div className="fixed inset-0 bg-gradient-to-br from-[var(--accent)]/5 via-transparent to-purple-500/5 pointer-events-none" />

      <div className="w-full max-w-md relative z-10 fade-up">
        {/* Logo */}
        <div className="text-center mb-10">
          <h1 className="text-5xl font-bold text-white mb-2">
            Shople
          </h1>
          <p className="text-white/40 text-sm">
            Creator Studio
          </p>
        </div>

        {/* Card */}
        <div className="fade-card p-8">
          <h2 className="text-2xl font-bold text-white mb-6 text-center">
            Войти в аккаунт
          </h2>

          <LoginForm />
        </div>

        <Link
          href="/"
          className="block text-center mt-8 text-sm text-white/30 hover:text-white/60 transition-colors"
        >
          ← Вернуться на главную
        </Link>
      </div>
    </main>
  );
}
