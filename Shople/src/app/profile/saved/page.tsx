import Link from "next/link";
import Image from "next/image";

// Заглушка: в будущем — данные из Supabase (saved_videos join with videos)
const mockSavedVideos = [
  {
    id: "1",
    creatorId: "creator-1",
    title: "Обзор новинок осени 2026",
    authorName: "Анна Стиль",
    thumbnailUrl: "",
  },
  {
    id: "2",
    creatorId: "creator-2",
    title: "Топ-5 гаджетов до 5000₽",
    authorName: "ТехноБлог",
    thumbnailUrl: "",
  },
  {
    id: "3",
    creatorId: "creator-3",
    title: "Распаковка посылок из Китая",
    authorName: "ShopperDaily",
    thumbnailUrl: "",
  },
  {
    id: "4",
    creatorId: "creator-4",
    title: "Лайфхаки для уютного дома",
    authorName: "HomeVibes",
    thumbnailUrl: "",
  },
  {
    id: "5",
    creatorId: "creator-5",
    title: "Как одеваться в погоду -10",
    authorName: "Модный Приговор",
    thumbnailUrl: "",
  },
  {
    id: "6",
    creatorId: "creator-6",
    title: "Бюджетный ужин за 15 минут",
    authorName: "ВкусноПросто",
    thumbnailUrl: "",
  },
];

const placeholderAvatar = "🎬";

export default function SavedVideosPage() {
  const hasSavedVideos = mockSavedVideos.length > 0;

  return (
    <div className="p-8 min-h-screen">
      {/* Header */}
      <div className="mb-8 fade-up">
        <h1 className="text-4xl text-white mb-2">Сохранённые видео</h1>
        <p className="text-white/50">
          {hasSavedVideos
            ? `В вашей коллекции ${mockSavedVideos.length} видео`
            : ""}
        </p>
      </div>

      {/* Empty state */}
      {!hasSavedVideos && <EmptyState />}

      {/* Saved videos grid */}
      {hasSavedVideos && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {mockSavedVideos.map((video) => (
            <Link
              key={video.id}
              href={`/profile/${video.creatorId}`}
              className="group block"
            >
              <div className="aspect-[9/16] bg-[var(--surface-card)] rounded-2xl overflow-hidden relative hover:scale-[1.02] transition-all duration-300">
                {/* Thumbnail placeholder */}
                {video.thumbnailUrl ? (
                  <Image
                    src={video.thumbnailUrl}
                    alt={video.title}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/20 text-5xl group-hover:text-white/30 transition-colors duration-300">
                    {placeholderAvatar}
                  </div>
                )}

                {/* Gradient overlay + info */}
                <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                  <p className="text-sm text-white font-medium line-clamp-2">
                    {video.title}
                  </p>
                  <p className="text-xs text-white/50 mt-1">
                    {video.authorName}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== Empty State ===================== */
function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-24 fade-up">
      <div className="text-6xl mb-6 opacity-60">🔖</div>
      <h2 className="text-xl text-white/70 font-medium mb-2 text-center">
        Вы ещё не сохранили ни одного видео
      </h2>
      <p className="text-white/40 text-sm text-center mb-8 max-w-sm">
        Нажмите на иконку закладки, чтобы сохранить видео
      </p>
      <Link
        href="/"
        className="fade-button inline-flex items-center gap-2"
      >
        <svg
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
          />
        </svg>
        Смотреть ленту
      </Link>
    </div>
  );
}
