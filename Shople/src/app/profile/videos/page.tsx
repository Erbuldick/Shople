import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from '@/lib/supabase/server'
import VideoCardClient from '@/components/profile/VideoCardClient'

export const metadata: Metadata = {
  title: "Мои видео — Личный кабинет",
  description: "Управление вашими видео",
};

// ─── Типы ───────────────────────────────────────────────────────────
type VideoStatus = "published" | "draft" | "processing" | "rejected";

interface Video {
  id: string;
  title: string;
  status: VideoStatus;
  createdAt: string;
  updatedAt: string;
}

// ─── Статусы с цветами и метками ───────────────────────────────────
const statusConfig: Record<
  VideoStatus,
  {
    label: string;
    bg: string;
    text: string;
    dot: string;
  }
> = {
  published: {
    label: "Опубликовано",
    bg: "rgba(16, 185, 129, 0.15)",
    text: "text-emerald-400",
    dot: "bg-emerald-400",
  },
  draft: {
    label: "Черновик",
    bg: "rgba(245, 158, 11, 0.15)",
    text: "text-amber-400",
    dot: "bg-amber-400",
  },
  processing: {
    label: "Обработка",
    bg: "rgba(59, 130, 246, 0.15)",
    text: "text-blue-400",
    dot: "bg-blue-400",
  },
  rejected: {
    label: "Отклонено",
    bg: "rgba(239, 68, 68, 0.15)",
    text: "text-red-400",
    dot: "bg-red-400",
  },
};

// ─── Утилиты ────────────────────────────────────────────────────────
function formatDate(dateStr: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(dateStr));
}

// ─── Пустое состояние ──────────────────────────────────────────────
function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
      <div className="text-7xl mb-6 opacity-60">🎬</div>
      <h2 className="text-2xl font-bold text-white/80 mb-2">
        У вас пока нет видео
      </h2>
      <p className="text-white/40 mb-8 max-w-sm">
        Загрузите ваше первое видео, чтобы начать зарабатывать на шопинг-контенте
      </p>
      <Link
        href="/profile/uploads"
        className="fade-button inline-flex items-center gap-2"
      >
        <span>Загрузить видео</span>
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 4v16m8-8H4"
          />
        </svg>
      </Link>
    </div>
  );
}

// ─── Основная страница ──────────────────────────────────────────────
export default async function ProfileVideos() {
  const supabase = await createClient()

  // Получаем видео пользователя
  let videos: Video[] = []

  if (supabase) {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: videoData } = await supabase
        .from('videos')
        .select('id, title, status, created_at, updated_at')
        .eq('creator_id', user.id)
        .order('created_at', { ascending: false })

      videos = (videoData || []).map((v: any) => ({
        id: v.id,
        title: v.title,
        status: v.status as VideoStatus,
        createdAt: v.created_at,
        updatedAt: v.updated_at,
      }))
    }
  }

  return (
    <div className="p-8 min-h-screen">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-10 fade-up">
        <div>
          <h1 className="text-4xl text-white mb-1">Мои видео</h1>
          <p className="text-white/50 text-sm">
            Управляйте своими видео и следите за статусом
          </p>
        </div>
        <Link
          href="/profile/uploads"
          className="fade-button inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <span>Загрузить</span>
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 4v16m8-8H4"
            />
          </svg>
        </Link>
      </div>

      {/* Список видео */}
      {videos.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 fade-up">
          {videos.map((video) => (
            <VideoCardClient key={video.id} video={video} />
          ))}
        </div>
      )}
    </div>
  );
}
