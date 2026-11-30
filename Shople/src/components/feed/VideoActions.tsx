'use client'

import ActionRail from './ActionRail'
import { useVideoReactions } from '@/hooks/useVideoReactions'

export interface VideoActionsItem {
  id: string
  likeCount: number
  saveCount: number
  isLiked: boolean
  isSaved: boolean
}

interface VideoActionsProps {
  item: VideoActionsItem
  commentCount: number
  muted: boolean
  onToggleMute: () => void
  onShare: (videoId: string) => void
  onReport: (videoId: string) => void
  onComments: () => void
  onPrev?: () => void
  onNext?: () => void
  canPrev?: boolean
  canNext?: boolean
}

/**
 * Столбец кнопок рядом с видео (справа от «экрана телефона»).
 * Держит состояние лайка/сохранения активного видео.
 *
 * Компонент не перемонтируется при листании (иначе мигают картинки),
 * поэтому состояние синхронизируется с данными нового видео внутри хука,
 * а ответ по уже покинутому видео отбрасывается.
 */
export default function VideoActions({
  item,
  commentCount,
  muted,
  onToggleMute,
  onShare,
  onReport,
  onComments,
  onPrev,
  onNext,
  canPrev = false,
  canNext = false,
}: VideoActionsProps) {
  const { liked, saved, likeCount, saveCount, toggleLike, toggleSave } = useVideoReactions(item)

  return (
    <ActionRail
      videoId={item.id}
      likeCount={likeCount}
      commentCount={commentCount}
      saveCount={saveCount}
      isLiked={liked}
      isSaved={saved}
      muted={muted}
      onLike={() => void toggleLike()}
      onSave={() => void toggleSave()}
      onShare={onShare}
      onReport={onReport}
      onToggleMute={onToggleMute}
      onComments={onComments}
      onPrev={onPrev}
      onNext={onNext}
      canPrev={canPrev}
      canNext={canNext}
    />
  )
}
