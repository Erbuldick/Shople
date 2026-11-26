import Link from "next/link";
import { fetchSavedVideos } from "@/lib/api/creator";
import SavedVideoCard from "@/components/profile/SavedVideoCard";

export const metadata = {
  title: "Сохранённые — Личный кабинет",
  description: "Видео, которые вы сохранили",
};

export default async function SavedVideosPage() {
  const saved = await fetchSavedVideos();

  return (
    <div className="p-6 md:p-8 min-h-screen">
      <div className="mb-8 fade-up">
        <h1 className="text-3xl md:text-4xl text-white mb-2">Сохранённые видео</h1>
        <p className="text-white/50">
          {saved.length > 0
            ? `В вашей коллекции ${saved.length} ${saved.length === 1 ? "видео" : "видео"}`
            : "Здесь появятся видео, которые вы сохранили"}
        </p>
      </div>

      {saved.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 fade-up">
          <div className="text-5xl mb-6 opacity-50">🔖</div>
          <h2 className="text-xl text-white/70 font-medium mb-2 text-center">
            Вы ещё не сохранили ни одного видео
          </h2>
          <p className="text-white/40 text-sm text-center mb-8 max-w-sm">
            Нажмите на иконку закладки в ленте, чтобы сохранить видео
          </p>
          <Link href="/" className="fade-button inline-flex items-center gap-2">
            Смотреть ленту
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2.5 fade-up">
          {saved.map((video) => (
            <SavedVideoCard key={video.videoId} video={video} />
          ))}
        </div>
      )}
    </div>
  );
}
