/** Отвечаем только на чужие комментарии с текстом (свои ответы аккаунта пропускаем, как в сценарии Make). */
export function shouldAutoReply(input: {
  igAccountId: string | undefined;
  fromId: string | undefined;
  text: string | undefined;
  enabled: boolean;
}): boolean {
  if (!input.enabled || !input.igAccountId) return false;
  if (!input.fromId || input.fromId === input.igAccountId) return false;
  return Boolean(input.text && input.text.trim());
}

/** Сообщение для ИИ: текст комментария, подпись поста (главный источник по ценам) и прошлая переписка с этим человеком. */
export function buildAutoReplyInput(
  comment: string,
  caption: string | null,
  history: Array<{ message: string | null; auto_reply: string | null }>,
): string {
  const past = history
    .filter((h) => h.message || h.auto_reply)
    .map((h) => `user ; ${h.message ?? ""}\nassistant ; ${h.auto_reply ?? ""}`)
    .join("\n");
  return [
    past ? `История общения с этим пользователем:\n${past}\n` : "",
    `this is the text comment\n${comment}`,
    `\nКогда спрашивают сколько стоит или задают похожие вопросы, в первую очередь бери информацию тут for this post ${caption ?? "(подписи нет)"}`,
    "\nдалее формулируй ответ и отвечай. Верни только текст ответа, без кавычек.",
  ].join("\n");
}

/** Убираем кавычки — инструкция запрещает их в ответе. */
export function cleanReply(text: string): string {
  return text.replace(/["«»“”]/g, "").trim().slice(0, 2000);
}

/** Instagram не принимает личные сообщения длиннее 1000 символов. */
export const IG_DM_MAX = 1000;

/** Текст личного сообщения после комментария: готовый текст из настроек важнее текста ИИ. */
export function dmText(template: string | null | undefined, aiText: string | null | undefined): string {
  const t = (template?.trim() || cleanReply(aiText ?? "")).trim();
  return t.length > IG_DM_MAX ? t.slice(0, IG_DM_MAX - 1).trimEnd() + "…" : t;
}

/** Указание ИИ: то же обращение, но уже лично в директ. */
export const DM_INPUT_SUFFIX =
  "\n\nТеперь напиши этому человеку личное сообщение в директ (не публичный ответ): поздоровайся, коротко ответь на его комментарий по существу и спроси, на какой номер телефона менеджеру удобно позвонить. Не повторяй дословно публичный ответ.";
