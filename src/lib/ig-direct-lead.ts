/** Казахстанский номер в тексте: +7 7xx…, 8 7xx…, 87xx…, 7xx… с пробелами, скобками и дефисами. */
const PHONE_RE = /(?<![\d+])(?:\+?\s*[78][\s\-()]*)?7(?:[\s\-()]*\d){9}(?!\d)/;

/** Находит телефон в сообщении и приводит к виду +7XXXXXXXXXX (как у остальных лидов). */
export function findKzPhone(text: string | null | undefined): { phone: string; raw: string } | null {
  const m = PHONE_RE.exec(text ?? "");
  if (!m) return null;
  const digits = m[0].replace(/\D/g, "");
  const ten = digits.length === 11 ? digits.slice(1) : digits;
  if (ten.length !== 10 || ten[0] !== "7") return null;
  return { phone: `+7${ten}`, raw: m[0] };
}

const NOT_A_NAME =
  /^(меня|зовут|мой|моя|мое|моё|номер|номера|телефон|телефона|тел|это|я|на|по|и|вот|мне|нам|мы|вы|наберите|набери|позвоните|позвони|звоните|звони|перезвоните|перезвони|пишите|ватсап|вацап|whatsapp|wa|здравствуйте|здраствуйте|добрый|день|вечер|утро|привет|салем|сәлем|спасибо|пожалуйста|да|нет|ок|хорошо|можно|name|phone|number|full|city|имя)$/i;

/** Имя рядом с номером: «Ерлан 87011234567», «меня зовут Айдар, 8 701…». Длинные фразы именем не считаем. */
export function nameNearPhone(text: string | null | undefined, rawPhone: string): string | null {
  const rest = (text ?? "").replace(rawPhone, " ");
  if (/\d/.test(rest)) return null;
  const words = rest.split(/[^\p{L}-]+/u).filter(Boolean);
  if (words.length > 6) return null;
  const name = words.filter((w) => !NOT_A_NAME.test(w));
  if (name.length < 1 || name.length > 3 || name.some((w) => w.length < 2)) return null;
  return name.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/** Имя лида: из сообщения → из формы Instagram → имя профиля → @ник. */
export function pickLeadName(input: {
  fromText: string | null;
  fromForm: string | null;
  profileName: string | null;
  username: string | null;
}): string {
  return (
    input.fromText ||
    input.fromForm ||
    input.profileName?.trim() ||
    (input.username ? `@${input.username}` : "Клиент из Instagram")
  );
}

/** Один и тот же номер в базе может быть записан как +7…, 7… или 8… */
export function phoneVariants(phone: string): string[] {
  const ten = phone.replace(/\D/g, "").slice(-10);
  return [`+7${ten}`, `7${ten}`, `8${ten}`];
}
