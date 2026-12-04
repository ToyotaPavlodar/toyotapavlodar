export const CRM_STAGES = [
  { id: "ig_comment", label: "Комментарии Instagram", hint: "Комментарии под постами и рекламой" },
  { id: "ig_direct", label: "Директ Instagram", hint: "Новые сообщения в директ" },
  { id: "contacted", label: "Связались", hint: "Ответили клиенту, взяли телефон" },
  { id: "qualified", label: "Квалифицирован", hint: "Есть интерес и бюджет" },
  { id: "meeting", label: "Встреча / тест-драйв", hint: "Назначен визит в салон" },
  { id: "deal_won", label: "Сделка", hint: "Покупка оформлена" },
  { id: "deal_lost", label: "Отказ", hint: "Клиент не купил" },
] as const;

export type CrmStage = (typeof CRM_STAGES)[number]["id"];

/** Входящее из Instagram всегда попадает в свой первый столбец. */
export function initialStageForSource(source: "ig_comment" | "ig_direct" | "manual"): CrmStage {
  if (source === "ig_comment") return "ig_comment";
  if (source === "ig_direct") return "ig_direct";
  return "contacted";
}

export function isClosedStage(stage: CrmStage): boolean {
  return stage === "deal_won" || stage === "deal_lost";
}
