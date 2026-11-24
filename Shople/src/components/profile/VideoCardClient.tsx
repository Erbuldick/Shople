'use client'

interface Video {
  id: string;
  title: string;
  status: "published" | "draft" | "processing" | "rejected";
  createdAt: string;
  updatedAt: string;
}

const statusConfig = {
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

export default function VideoCardClient({ video }: { video: Video }) {
  const cfg = statusConfig[video.status];

  const handlePublish = async () => {
    try {
      const res = await fetch(`/api/videos/${video.id}/publish`, {
        method: 'POST',
      })
      if (res.ok) {
        window.location.reload()
      }
    } catch (err) {
      console.error('Publish failed:', err)
    }
  }

  return (
    <div className="fade-card overflow-hidden group cursor-pointer">
      {/* Thumbnail placeholder */}
      <div className="aspect-video bg-[var(--surface-overlay)] flex items-center justify-center relative">
        <svg
          className="w-12 h-12 text-white/12 group-hover:text-white/25 transition-colors duration-300"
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

        <span
          className={`absolute top-3 right-3 text-xs font-medium px-3 py-1 rounded-full flex items-center gap-1.5 ${cfg.bg} ${cfg.text}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
          {cfg.label}
        </span>
      </div>

      {/* Info */}
      <div className="p-4">
        <h3 className="text-white/85 font-medium text-sm truncate mb-3">
          {video.title}
        </h3>

        <div className="flex items-center justify-between">
          <span className="text-white/30 text-xs">
            {new Intl.DateTimeFormat("ru-RU", {
              day: "numeric",
              month: "long",
              year: "numeric",
            }).format(new Date(video.updatedAt))}
          </span>

          <div className="flex items-center gap-2">
            {video.status === 'draft' && (
              <button
                onClick={handlePublish}
                className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors duration-200 px-2 py-1 rounded-lg hover:bg-emerald-500/10"
              >
                ✅ Опубликовать
              </button>
            )}
            <button
              className="text-xs text-white/40 hover:text-[var(--accent)] transition-colors duration-200 px-2 py-1 rounded-lg hover:bg-white/5"
            >
              ✏️ Редактировать
            </button>
            <button
              className="text-xs text-white/40 hover:text-red-400 transition-colors duration-200 px-2 py-1 rounded-lg hover:bg-red-500/10"
            >
              🗑️ Удалить
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
