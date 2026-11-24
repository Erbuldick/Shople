import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Дашборд — Личный кабинет",
  description: "Обзор вашей статистики",
};

// Заглушки видео
const mockVideos = [
  {
    id: 1,
    title: "Обзор новинок осени",
    status: "На модерации",
    views: "—",
  },
  {
    id: 2,
    title: "Топ-5 гаджетов 2026",
    status: "Опубликовано",
    views: "—",
  },
  {
    id: 3,
    title: "Распаковка посылок",
    status: "Черновик",
    views: "—",
  },
  {
    id: 4,
    title: "Лайфхаки для дома",
    status: "Опубликовано",
    views: "—",
  },
];

// Статусы с цветами
const statusConfig: Record<string, { bg: string; text: string }> = {
  "Опубликовано": { bg: "rgba(16, 185, 129, 0.15)", text: "text-emerald-400" },
  "На модерации": { bg: "rgba(245, 158, 11, 0.15)", text: "text-amber-400" },
  "Черновик": { bg: "rgba(255, 255, 255, 0.08)", text: "text-white/40" },
};

export default function ProfileDashboard() {
  return (
    <div className="p-8 min-h-screen">
      {/* Header */}
      <div className="mb-10 fade-up">
        <h1 className="text-4xl text-white mb-2">Дашборд</h1>
        <p className="text-white/50">Обзор вашей статистики</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        {[
          { label: "Просмотры", value: "0", color: "from-[var(--accent)] to-blue-500" },
          { label: "Клики", value: "0", color: "from-[var(--accent)] to-purple-500" },
          { label: "Конверсия", value: "0%", color: "from-[var(--accent)] to-emerald-500" },
        ].map((stat, i) => (
          <div
            key={i}
            className="fade-card p-6 relative overflow-hidden"
          >
            {/* Градиентная полоска сверху */}
            <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${stat.color}`} />

            <div className="text-white/50 text-sm font-medium mb-2">
              {stat.label}
            </div>
            <div className={`text-4xl font-bold bg-gradient-to-r ${stat.color} bg-clip-text text-transparent`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Последние видео */}
      <div className="mb-8">
        <h2 className="text-2xl text-white/90 mb-6">Последние видео</h2>
      </div>

      {mockVideos.length === 0 ? (
        <div className="fade-card p-12 text-center">
          <p className="text-white/40 text-sm">
            Нет видео. Загрузите первое!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {mockVideos.map((video) => {
            const status = statusConfig[video.status] || statusConfig["Черновик"];
            return (
              <div
                key={video.id}
                className="fade-card overflow-hidden group cursor-pointer"
              >
                {/* Thumbnail placeholder */}
                <div className="aspect-video bg-[var(--surface-overlay)] flex items-center justify-center relative">
                  {/* Placeholder icon */}
                  <svg
                    className="w-12 h-12 text-white/15 group-hover:text-white/25 transition-colors duration-300"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1}
                      d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                    />
                  </svg>

                  {/* Status badge */}
                  <span
                    className={`absolute top-3 right-3 text-xs font-medium px-3 py-1 rounded-full ${status.bg} ${status.text}`}
                  >
                    {video.status}
                  </span>
                </div>

                {/* Info */}
                <div className="p-4">
                  <h3 className="text-white/80 font-medium text-sm truncate">
                    {video.title}
                  </h3>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-white/30 text-xs">Просмотры: {video.views}</span>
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
