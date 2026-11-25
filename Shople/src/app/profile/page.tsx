import type { Metadata } from "next";
import Link from "next/link";
import { fetchCreatorStats, fetchLatestVideos } from "@/lib/api/creator";
import { categoryLabel } from "@/lib/categories";

export const metadata: Metadata = {
  title: "Дашборд — Личный кабинет",
  description: "Обзор вашей статистики",
};

const statusLabels: Record<string, { label: string; cls: string }> = {
  published: { label: "Опубликовано", cls: "bg-emerald-500/15 text-emerald-400" },
  draft: { label: "Черновик", cls: "bg-amber-500/15 text-amber-400" },
  processing: { label: "Обработка", cls: "bg-blue-500/15 text-blue-400" },
  rejected: { label: "Отклонено", cls: "bg-red-500/15 text-red-400" },
};

function formatNumber(n: number): string {
  return n.toLocaleString("ru-RU");
}

export default async function ProfileDashboard() {
  const [stats, latest] = await Promise.all([fetchCreatorStats(), fetchLatestVideos(3)]);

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
        <div className="space-y-2">
          {latest.map((video) => {
            const status = statusLabels[video.status] ?? statusLabels.draft;
            const category = categoryLabel(video.category);

            return (
              <div
                key={video.id}
                className="flex items-center gap-4 bg-[#222] rounded-2xl p-3 hover:bg-white/5 transition-colors"
              >
                <div className="w-10 h-[71px] rounded-xl bg-[var(--surface-overlay)] overflow-hidden flex-shrink-0">
                  {video.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={video.thumbnail_url}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center text-white/20 text-lg font-bold">
                      {video.title[0]?.toUpperCase() ?? "🎬"}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-white/90 text-sm font-medium truncate">{video.title}</p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-white/35">
                    <span>{formatNumber(video.view_count)} просмотров</span>
                    {category && (
                      <>
                        <span>·</span>
                        <span>{category}</span>
                      </>
                    )}
                  </div>
                </div>

                <span className={`text-[11px] px-2.5 py-1 rounded-full flex-shrink-0 ${status.cls}`}>
                  {status.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
