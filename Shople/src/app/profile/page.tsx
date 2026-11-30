import type { Metadata } from "next";
import Link from "next/link";
import { fetchCreatorStats, fetchLatestVideos } from "@/lib/api/creator";
import { fetchProductClicks, type ProductClicksStats } from "@/lib/api/analytics";
import ProductClicksCard from "@/components/profile/ProductClicksCard";
import { categoryLabel } from "@/lib/categories";
import VideoThumb from "@/components/profile/VideoThumb";

export const metadata: Metadata = {
  title: "Дашборд — Личный кабинет",
  description: "Обзор вашей статистики",
};

const statusLabels: Record<string, { label: string; cls: string }> = {
  published: { label: "Опубликовано", cls: "bg-emerald-500 text-white shadow-lg shadow-emerald-500/25" },
  draft: { label: "Черновик", cls: "bg-amber-500 text-black shadow-lg shadow-amber-500/25" },
  processing: { label: "Обработка", cls: "bg-blue-500 text-white shadow-lg shadow-blue-500/25" },
  rejected: { label: "Отклонено", cls: "bg-red-500 text-white shadow-lg shadow-red-500/25" },
};

function formatNumber(n: number): string {
  return n.toLocaleString("ru-RU");
}

export default async function ProfileDashboard() {
  const [stats, latest, productClicks] = await Promise.all([
    fetchCreatorStats(),
    fetchLatestVideos(3),
    // Разбивка по товарам не должна ронять весь дашборд: ошибка — мягкая подсказка
    fetchProductClicks(30).catch((): ProductClicksStats | null => null),
  ]);

  const cards = [
    { label: "Просмотры", value: formatNumber(stats.totalViews), accent: "from-[var(--accent)] to-blue-500" },
    { label: "Клики", value: formatNumber(stats.totalClicks), accent: "from-[var(--accent)] to-purple-500" },
    { label: "Конверсия", value: `${stats.conversion}%`, accent: "from-[var(--accent)] to-emerald-500" },
    { label: "Видео", value: formatNumber(stats.videoCount), accent: "from-[var(--accent)] to-pink-500" },
  ];

  return (
    <div className="p-6 md:p-8 min-h-screen">
      <div className="mb-8 fade-up">
        <h1 className="text-3xl md:text-4xl text-white mb-2">Дашборд</h1>
        <p className="text-white/50">Обзор вашей статистики</p>
      </div>

      {/* Метрики */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        {cards.map((card) => (
          <div key={card.label} className="fade-card p-5 relative overflow-hidden">
            <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r ${card.accent}`} />
            <div className="text-white/50 text-sm font-medium mb-2">{card.label}</div>
            <div className={`text-3xl font-bold bg-gradient-to-r ${card.accent} bg-clip-text text-transparent`}>
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* Переходы по товарам: какой товар реально приводит зрителей в магазин */}
      <div className="mb-10">
        <ProductClicksCard stats={productClicks} />
      </div>

      {/* Последние видео */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl md:text-2xl text-white/90">Последние видео</h2>
        {latest.length > 0 && (
          <Link href="/profile/videos" className="text-sm text-[var(--accent)] hover:underline">
            Все видео
          </Link>
        )}
      </div>

      {latest.length === 0 ? (
        <div className="fade-card p-10 text-center">
          <p className="text-white/40 text-sm mb-4">Вы ещё не загрузили ни одного видео</p>
          <Link href="/profile/uploads" className="fade-button inline-flex">
            Загрузить видео
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2.5">
          {latest.map((video) => {
            const status = statusLabels[video.status] ?? statusLabels.draft;
            const category = categoryLabel(video.category);

            return (
              <div
                key={video.id}
                className="relative rounded-3xl overflow-hidden bg-[#222]"
                style={{ aspectRatio: '9 / 16' }}
              >
                <VideoThumb
                  src={video.hls_url}
                  poster={video.thumbnail_url}
                  title={video.title}
                  hoverPlay
                />

                {/* Верхнее затемнение — под бейдж статуса */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/80 to-transparent" />

                <span
                  className={`absolute top-2 left-2 text-[11px] font-semibold px-2.5 py-1 rounded-full backdrop-blur-sm ${status.cls}`}
                >
                  {status.label}
                </span>

                {/* Нижнее затемнение — под текст и просмотры */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/90 via-black/50 to-transparent" />

                <div className="absolute inset-x-0 bottom-0 p-2.5">
                  <p className="text-white text-sm font-medium line-clamp-2 leading-snug">
                    {video.title}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-white/70">
                    <span>{formatNumber(video.view_count)} 👁</span>
                    {category && (
                      <>
                        <span className="text-white/30">·</span>
                        <span className="truncate">{category}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
