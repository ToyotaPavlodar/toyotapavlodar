import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";
import logo from "@/assets/logo.png";
import toyotaLogo from "@/assets/toyota_center_pavlodar.jpg.asset.json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { pageMeta } from "@/lib/page-meta";
import { submitZayavka } from "@/lib/zayavka.functions";
import { maskKzPhone, parseIgNick, parseZayavkaBrand, ZAYAVKA_BRANDS, zayavkaSchema, type ZayavkaBrand } from "@/lib/zayavka";

export const Route = createFileRoute("/zayavka")({
  validateSearch: (search: Record<string, unknown>) => {
    const brand = parseZayavkaBrand(search["brand"]);
    const ig = parseIgNick(search["ig"]);
    return { ...(brand ? { brand } : {}), ...(ig ? { ig } : {}) };
  },
  head: () => ({
    ...pageMeta("Оставить заявку — Автодом Павлодар", "Оставьте имя и телефон, и менеджер свяжется с вами в ближайшее время."),
  }),
  component: ZayavkaPage,
});

/** Brand logos provided by the owner; brands without one show the dealer logo. */
const BRAND_LOGOS: Partial<Record<ZayavkaBrand, string>> = { toyota: toyotaLogo.url };

function ZayavkaPage() {
  const { brand, ig } = Route.useSearch();
  const info = brand ? ZAYAVKA_BRANDS[brand] : null;
  const brandLogo = brand ? BRAND_LOGOS[brand] : undefined;
  const send = useServerFn(submitZayavka);
  const startedAt = useRef(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+7");
  const [interest, setInterest] = useState("");
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<{ name?: string; phone?: string; interest?: string; form?: string }>({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!brand || sending) return;
    const parsed = zayavkaSchema.safeParse({
      brand, ig: ig ?? null, name, phone, interest, website, elapsedMs: Date.now() - startedAt.current,
    });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setErrors({
        ...(f.name?.[0] ? { name: f.name[0] } : {}),
        ...(f.phone?.[0] ? { phone: f.phone[0] } : {}),
        ...(f.interest?.[0] ? { interest: f.interest[0] } : {}),
      });
      return;
    }
    setErrors({});
    setSending(true);
    try {
      const r = await send({ data: parsed.data });
      if (r.ok) setDone(true);
      else setErrors({ form: "Не удалось отправить заявку. Попробуйте ещё раз." });
    } catch {
      setErrors({ form: "Не удалось отправить заявку. Проверьте интернет и попробуйте ещё раз." });
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="min-h-dvh bg-secondary/40 px-4 py-6 sm:py-12">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
        <div className="h-1.5" style={{ backgroundColor: info?.color ?? "var(--brand)" }} />
        <div className="px-5 pb-6 pt-5 sm:px-7">
          <div className="flex flex-col items-center text-center">
            {brandLogo ? (
              <img src={brandLogo} alt="" width={981} height={280} className="mb-4 h-auto w-full max-w-72 rounded-xl" fetchPriority="high" />
            ) : (
              <img src={logo} alt="Автодом Павлодар" width={160} height={160} className="-mb-3 h-28 w-28 object-contain" fetchPriority="high" />
            )}
            <h1 className="text-xl font-semibold leading-tight">{info?.title ?? "Автодом Павлодар"}</h1>
          </div>

          {!info ? (
            <p className="mt-5 text-center text-sm text-muted-foreground" role="alert">
              Ссылка открыта не полностью. Откройте её ещё раз из сообщения в Instagram.
            </p>
          ) : done ? (
            <div className="mt-6 flex flex-col items-center gap-3 text-center" role="status">
              <CheckCircle2 className="h-12 w-12 text-brand" aria-hidden />
              <p className="text-lg font-medium">Спасибо, менеджер свяжется с вами в ближайшее время</p>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="mt-5 grid gap-4">
              <p className="text-center text-sm text-muted-foreground">Оставьте контакты — менеджер перезвонит и ответит на вопросы.</p>
              <div className="grid gap-1.5">
                <Label htmlFor="z-name">Имя</Label>
                <Input
                  id="z-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100}
                  className="h-12 text-base" aria-invalid={!!errors.name} aria-describedby={errors.name ? "z-name-err" : undefined}
                />
                {errors.name && <p id="z-name-err" className="text-sm text-destructive">{errors.name}</p>}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="z-phone">Телефон</Label>
                <Input
                  id="z-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone}
                  onChange={(e) => setPhone(maskKzPhone(e.target.value))} placeholder="+7 (7XX) XXX-XX-XX"
                  className="h-12 text-base" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "z-phone-err" : undefined}
                />
                {errors.phone && <p id="z-phone-err" className="text-sm text-destructive">{errors.phone}</p>}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="z-interest">
                  Что интересует <span className="font-normal text-muted-foreground">(необязательно)</span>
                </Label>
                <Textarea
                  id="z-interest" value={interest} onChange={(e) => setInterest(e.target.value)} maxLength={500} rows={3}
                  className="text-base" placeholder="Например: модель, комплектация, кредит или trade-in"
                  aria-invalid={!!errors.interest} aria-describedby={errors.interest ? "z-interest-err" : undefined}
                />
                {errors.interest && <p id="z-interest-err" className="text-sm text-destructive">{errors.interest}</p>}
              </div>
              {/* Ловушка для ботов: людям поле не видно. */}
              <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden>
                <label htmlFor="z-website">Сайт</label>
                <input id="z-website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </div>
              {errors.form && <p className="text-sm text-destructive" role="alert">{errors.form}</p>}
              <Button type="submit" size="lg" disabled={sending} className="h-12 text-base">
                {sending ? "Отправляю…" : "Отправить заявку"}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Отправляя заявку, вы соглашаетесь с{" "}
                <Link to="/privacy" className="underline">политикой конфиденциальности</Link>.
              </p>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
