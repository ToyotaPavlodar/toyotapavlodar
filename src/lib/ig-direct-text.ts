const LABELS: Record<string, string> = {
  image: "📷 Фото",
  video: "🎬 Видео",
  audio: "🎤 Голосовое сообщение",
  file: "📎 Файл",
  share: "↪️ Переслал(а) публикацию",
  story_mention: "Упомянул(а) вас в истории",
  ig_reel: "🎬 Переслал(а) Reels",
  reel: "🎬 Переслал(а) Reels",
  template: "Заявка из Instagram (без текста)",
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

const OLD_PLACEHOLDERS = ["Сообщение без текста", "(вложение)", "Нажал(а) кнопку «Написать» (без текста)"];

/** В карточке нет настоящего текста клиента — только подпись-заглушка. */
export function isDirectPlaceholder(text: string | null | undefined): boolean {
  const t = text?.trim();
  return !t || OLD_PLACEHOLDERS.includes(t) || Object.values(LABELS).includes(t);
}

/** Заявка из формы Instagram приходит текстом: «Full name: …», «Phone number: …», «City: …». */
export function parseDirectForm(text: string | null | undefined): { name: string | null; phone: string | null; city: string | null } {
  const pick = (labels: string) => {
    const m = new RegExp(`^\\s*(?:${labels})\\s*:\\s*(.+)$`, "im").exec(text ?? "");
    return m?.[1]?.trim() || null;
  };
  return {
    name: pick("Full name|Полное имя|Имя и фамилия|ФИО|Имя"),
    phone: pick("Phone number|Номер телефона|Телефон"),
    city: pick("City|Город"),
  };
}
