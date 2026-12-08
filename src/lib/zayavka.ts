import { z } from "zod";

/** Public request form opened from Instagram Direct: /zayavka?brand=…&ig=… */
export const ZAYAVKA_BRANDS = {
  toyota: { title: "Тойота Центр Павлодар", color: "#EB0A1E" },
  lexus: { title: "Лексус Центр Павлодар", color: "#1A1A1A" },
  asp: { title: "Toyota Tested — автомобили с пробегом", color: "#0B2340" },
} as const;
export type ZayavkaBrand = keyof typeof ZAYAVKA_BRANDS;

export function parseZayavkaBrand(v: unknown): ZayavkaBrand | null {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return s === "toyota" || s === "lexus" || s === "asp" ? s : null;
}

/** Instagram nick from the link: without @, only characters Instagram allows; anything else is dropped. */
export function parseIgNick(v: unknown): string | null {
  const s = (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").trim().replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : null;
}

/** The ten digits after +7 from whatever is in the field (typed after the +7 prefix or pasted as 8… / 7…). */
export function phoneTen(value: string): string {
  let d = value.replace(/\D/g, "");
  if (value.trimStart().startsWith("+7")) d = d.slice(1);
  else if (d.length >= 11 && (d[0] === "8" || d[0] === "7")) d = d.slice(1);
  return d.slice(0, 10);
}

/** Mask: +7 (7XX) XXX-XX-XX, built only as far as digits are entered. */
export function maskKzPhone(value: string): string {
  const t = phoneTen(value);
  let out = "+7";
  if (t.length > 0) out += ` (${t.slice(0, 3)}`;
  if (t.length > 3) out += `) ${t.slice(3, 6)}`;
  if (t.length > 6) out += `-${t.slice(6, 8)}`;
  if (t.length > 8) out += `-${t.slice(8, 10)}`;
  return out;
}

/** +7XXXXXXXXXX for a complete Kazakhstan mobile number, otherwise null. */
export function canonicalKzPhone(value: string): string | null {
  const t = phoneTen(value);
  return t.length === 10 && t[0] === "7" ? `+7${t}` : null;
}

/** A person cannot fill the form faster than this; faster submissions are treated as bots. */
export const MIN_FILL_MS = 2000;

export const zayavkaSchema = z.object({
  brand: z.enum(["toyota", "lexus", "asp"]),
  ig: z.string().max(60).nullish(),
  name: z.string().trim().min(2, "Укажите имя").max(100, "Слишком длинное имя"),
  phone: z.string().max(40).refine((v) => canonicalKzPhone(v) !== null, "Укажите номер полностью: +7 (7XX) XXX-XX-XX"),
  interest: z.string().trim().max(500, "Не больше 500 символов").nullish(),
  /** Honeypot: people never see or fill it. */
  website: z.string().max(200).nullish(),
  elapsedMs: z.number().finite(),
});
export type ZayavkaInput = z.infer<typeof zayavkaSchema>;

export function looksLikeBot(d: Pick<ZayavkaInput, "website" | "elapsedMs">): boolean {
  return !!d.website?.trim() || d.elapsedMs < MIN_FILL_MS;
}
