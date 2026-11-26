import type { Metadata } from "next";
import Link from "next/link";
import { fetchMyVideos } from "@/lib/api/creator";
import VideoCardClient from "@/components/profile/VideoCardClient";

export const metadata: Metadata = {
  title: "Мои видео — Личный кабинет",
  description: "Управление вашими видео",
};

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
      <div className="text-6xl mb-6 opacity-50">🎬</div>
      <h2 className="text-2xl font-bold text-white/80 mb-2">У вас пока нет видео</h2>
      <p className="text-white/40 mb-8 max-w-sm">
        Загрузите ваше первое видео, чтобы начать зарабатывать на шопинг-контенте
      </p>
      <Link href="/profile/uploads" className="fade-button inline-flex items-center gap-2">
        Загрузить видео
      </Link>
    </div>
  );
}

export default async function ProfileVideos() {
  const videos = await fetchMyVideos();

  return (
    <div className="p-6 md:p-8 min-h-screen">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8 fade-up">
        <div>
          <h1 className="text-3xl md:text-4xl text-white mb-1">Мои видео</h1>
          <p className="text-white/50 text-sm">
            {videos.length > 0
              ? `${videos.length} ${videos.length === 1 ? "видео" : "видео"}`
              : "Управляйте своими видео и следите за статусом"}
          </p>
        </div>
        <Link
          href="/profile/uploads"
          className="fade-button inline-flex items-center gap-2 self-start sm:self-auto"
        >
          Загрузить
        </Link>
      </div>

      {videos.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2.5 fade-up">
          {videos.map((video) => (
            <VideoCardClient key={video.id} video={video} />
          ))}
        </div>
      )}
    </div>
  );
}
