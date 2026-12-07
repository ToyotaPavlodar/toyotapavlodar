const LABELS: Record<string, string> = {
  image: "📷 Фото",
  video: "🎬 Видео",
  audio: "🎤 Голосовое сообщение",
  file: "📎 Файл",
  share: "↪️ Переслал(а) публикацию",
  story_mention: "Упомянул(а) вас в истории",
  ig_reel: "🎬 Переслал(а) Reels",
  reel: "🎬 Переслал(а) Reels",
  template: "Нажал(а) кнопку «Написать» (без текста)",
};

/** Текст карточки директа: само сообщение, а если текста нет — что именно прислали. */
export function directMessageText(
  text: string | null | undefined,
  attachments?: Array<{ type?: string | undefined }> | null,
): string {
  if (text && text.trim()) return text;
  const type = attachments?.[0]?.type;
  return (type && LABELS[type]) || "Сообщение без текста";
}
