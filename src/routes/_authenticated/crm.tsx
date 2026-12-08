import { BUSINESS_TZ } from "@/lib/month-range";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/page-meta";
import { CRM_STAGES, type CrmStage } from "@/lib/crm-stages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Instagram, MessageCircle, Plus, Search, Phone } from "lucide-react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getDealThread, sendDealReply } from "@/lib/crm.functions";

type Thread = Awaited<ReturnType<typeof getDealThread>>;

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => pageMeta("CRM — воронка сделок · Автодом Павлодар", "Воронка заявок из Instagram: комментарии, директ, переговоры и сделки."),
  component: CrmBoard,
});

type Deal = {
  id: string;
  stage: CrmStage;
  source: string;
  name: string | null;
  ig_username: string | null;
  phone: string | null;
  message: string | null;
  auto_reply?: string | null;
  auto_reply_error?: string | null;
  auto_dm?: string | null;
  auto_dm_error?: string | null;
  note: string | null;
  amount_kzt: number | null;
  brand_id: string | null;
  position: number;
  created_at: string;
  updated_at: string;
};
type Brand = { id: string; name: string };

const empty = { name: "", phone: "", ig_username: "", message: "", note: "", amount_kzt: "", brand_id: "" };

function CrmBoard() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [q, setQ] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [edit, setEdit] = useState<Deal | "new" | null>(null);
  const [form, setForm] = useState(empty);
  const [newStage, setNewStage] = useState<CrmStage>("contacted");
  const [thread, setThread] = useState<Thread | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const loadThread = useServerFn(getDealThread);
  const sendReply = useServerFn(sendDealReply);
  const [reply, setReply] = useState("");
  const [replying, setReplying] = useState(false);

  async function submitReply(dealId: string) {
    const text = reply.trim();
    if (!text || replying) return;
    setReplying(true);
    try {
      const r = await sendReply({ data: { dealId, text } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setReply("");
      setThread((t) => (t ? { ...t, items: [...t.items, { text, mine: true, author: t.account, at: new Date().toISOString() }] } : t));
      if (r.botNotified) toast.success("Отправлено. Бот в этой переписке замолчит.");
      else toast.warning("Отправлено клиенту, но бот пока не уведомлён — CRM повторит попытку.");
    } catch (e) {
      toast.error("Не удалось отправить: " + (e instanceof Error ? e.message : ""));
    } finally {
      setReplying(false);
    }
  }

  const load = useCallback(async () => {
    const all: Deal[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from("crm_deals")
        .select("id, stage, source, name, ig_username, phone, message, auto_reply, auto_reply_error, auto_dm, auto_dm_error, note, amount_kzt, brand_id, position, created_at, updated_at")
        .order("position", { ascending: false })
        .range(from, from + 999);
      if (error) {
        toast.error("Не удалось загрузить CRM: " + error.message);
        return;
      }
      all.push(...((data ?? []) as Deal[]));
      if (!data || data.length < 1000) break;
    }
    setDeals(all);
  }, []);

  useEffect(() => {
    load();
    supabase.from("brands").select("id, name").order("sort_order").then(({ data }) => setBrands(data ?? []));
    const ch = supabase
      .channel("crm_deals")
      .on("postgres_changes", { event: "*", schema: "public", table: "crm_deals" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const brandName = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return deals;
    return deals.filter((d) =>
      [d.name, d.ig_username, d.phone, d.message, d.note].some((v) => v?.toLowerCase().includes(s)),
    );
  }, [deals, q]);

  async function moveTo(id: string, stage: CrmStage) {
    const prev = deals;
    const position = Date.now() / 1000;
    setDeals((ds) => ds.map((d) => (d.id === id ? { ...d, stage, position } : d)));
    const { error } = await supabase.from("crm_deals").update({ stage, position }).eq("id", id);
    if (error) {
      setDeals(prev);
      toast.error("Не удалось переместить: " + error.message);
    }
  }

  function openEdit(d: Deal | "new", stage?: CrmStage) {
    setEdit(d);
    if (stage) setNewStage(stage);
    setThread(null);
    setReply("");
    if (d !== "new" && d.source !== "manual") {
      setThreadLoading(true);
      loadThread({ data: { dealId: d.id } })
        .then((t) => {
          setThread(t);
          setForm((f) => ({
            ...f,
            name: f.name || t.name || "",
            ig_username: f.ig_username || t.username || "",
            phone: f.phone || t.phone || "",
            message: t.kind === "direct" && t.message ? t.message : f.message,
          }));
        })
        .catch((e) => toast.error("Не удалось загрузить из Instagram: " + (e instanceof Error ? e.message : "")))
        .finally(() => setThreadLoading(false));
    }
    setForm(
      d === "new"
        ? empty
        : {
            name: d.name ?? "",
            phone: d.phone ?? "",
            ig_username: d.ig_username ?? "",
            message: d.message ?? "",
            note: d.note ?? "",
            amount_kzt: d.amount_kzt?.toString() ?? "",
            brand_id: d.brand_id ?? "",
          },
    );
  }

  async function save() {
    const payload = {
      name: form.name || null,
      phone: form.phone || null,
      ig_username: form.ig_username || null,
      message: form.message || null,
      note: form.note || null,
      amount_kzt: form.amount_kzt ? Number(form.amount_kzt.replace(/\s/g, "")) : null,
      brand_id: form.brand_id || null,
    };
    const { error } =
      edit === "new"
        ? await supabase.from("crm_deals").insert({ ...payload, source: "manual", stage: newStage })
        : await supabase.from("crm_deals").update(payload).eq("id", (edit as Deal).id);
    if (error) return toast.error("Не сохранено: " + error.message);
    toast.success("Сохранено");
    setEdit(null);
    load();
  }

  const fmt = (n: number) => new Intl.NumberFormat("ru-RU").format(n) + " ₸";

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col px-3 py-4 sm:px-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">CRM · Воронка</h1>
          <p className="text-sm text-muted-foreground">Перетаскивайте карточки между этапами</p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="w-56 pl-8" placeholder="Поиск" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Button variant="brand" onClick={() => openEdit("new", "contacted")}>
            <Plus className="mr-1 h-4 w-4" /> Новая сделка
          </Button>
        </div>
      </div>

      <div className="flex flex-1 gap-3 overflow-x-auto pb-3">
        {CRM_STAGES.map((st) => {
          const items = filtered.filter((d) => d.stage === st.id);
          const sum = items.reduce((a, d) => a + (Number(d.amount_kzt) || 0), 0);
          return (
            <div
              key={st.id}
              onDragOver={(e) => {
                e.preventDefault();
                setOverStage(st.id);
              }}
              onDragLeave={() => setOverStage(null)}
              onDrop={() => {
                if (dragId) moveTo(dragId, st.id);
                setDragId(null);
                setOverStage(null);
              }}
              className={`flex w-72 shrink-0 flex-col rounded-2xl border bg-secondary/40 transition-colors ${
                overStage === st.id ? "border-brand bg-brand/5" : "border-border/70"
              }`}
            >
              <div className="border-b border-border/60 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{st.label}</span>
                  <span className="rounded-full bg-card px-2 py-0.5 text-xs font-semibold">{items.length}</span>
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {st.hint}
                  {sum > 0 ? ` · ${fmt(sum)}` : ""}
                </div>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto p-2">
                {items.map((d) => (
                  <button
                    key={d.id}
                    draggable
                    onDragStart={() => setDragId(d.id)}
                    onClick={() => openEdit(d)}
                    className="w-full cursor-grab rounded-xl border border-border/70 bg-card p-3 text-left shadow-xs transition hover:shadow-card active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {d.source === "ig_comment" ? (
                        <Instagram className="h-3.5 w-3.5 text-brand" />
                      ) : d.source === "ig_direct" ? (
                        <MessageCircle className="h-3.5 w-3.5 text-brand" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      {new Date(d.updated_at).toLocaleString("ru-RU", { timeZone: BUSINESS_TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      {d.brand_id && <span className="ml-auto truncate">{brandName.get(d.brand_id)}</span>}
                    </div>
                    <div className="mt-1 truncate font-medium">
                      {d.name || (d.ig_username ? "@" + d.ig_username : d.source === "ig_direct" ? "Клиент из директа" : "Без имени")}
                    </div>
                    {d.message && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{d.message}</p>}
                    {d.auto_reply && <p className="mt-1 line-clamp-2 rounded bg-primary/10 px-2 py-1 text-xs">🤖 {d.auto_reply}</p>}
                    {d.auto_reply_error && !d.auto_reply && <p className="mt-1 text-xs text-destructive">Автоответ не отправлен: {d.auto_reply_error}</p>}
                    {d.auto_dm && <p className="mt-1 line-clamp-2 rounded bg-primary/10 px-2 py-1 text-xs">✉️ В директ: {d.auto_dm}</p>}
                    {d.auto_dm_error && !d.auto_dm && <p className="mt-1 text-xs text-destructive">В директ не отправлено: {d.auto_dm_error}</p>}
                    <div className="mt-2 flex items-center justify-between text-xs">
                      {d.phone ? (
                        <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{d.phone}</span>
                      ) : <span />}
                      {d.amount_kzt ? <span className="font-semibold">{fmt(Number(d.amount_kzt))}</span> : null}
                    </div>
                    <Select value={d.stage} onValueChange={(v) => moveTo(d.id, v as CrmStage)}>
                      <SelectTrigger className="mt-2 h-7 text-xs md:hidden" onClick={(e) => e.stopPropagation()}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CRM_STAGES.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </button>
                ))}
                <button
                  onClick={() => openEdit("new", st.id)}
                  className="w-full rounded-xl border border-dashed border-border py-2 text-xs text-muted-foreground hover:bg-card"
                >
                  + Добавить
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={edit !== null} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {edit === "new" || edit === null
                ? "Новая сделка"
                : edit.source === "ig_comment"
                  ? "Комментарий в Instagram"
                  : edit.source === "ig_direct"
                    ? "Переписка в директе"
                    : "Карточка клиента"}
            </DialogTitle>
          </DialogHeader>
          {edit !== null && edit !== "new" && edit.source !== "manual" && (
            <div className="rounded-xl border border-border/70 bg-secondary/40 p-3 text-sm">
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {thread?.account && <span>Аккаунт: @{thread.account}</span>}
                <span>{new Date(edit.created_at).toLocaleString("ru-RU", { timeZone: BUSINESS_TZ })}</span>
                {(thread?.username || edit.ig_username) && (
                  <a
                    className="ml-auto inline-flex items-center gap-1 font-medium text-brand hover:underline"
                    href={`https://www.instagram.com/${thread?.username || edit.ig_username}/`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Профиль клиента <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {edit.source === "ig_comment" && (
                <>
                  {(thread?.caption || thread?.image) && (
                    <div className="mb-3 flex gap-3 rounded-lg bg-card p-2">
                      {thread.image && <img src={thread.image} alt="" className="h-16 w-16 shrink-0 rounded-md object-cover" />}
                      <div className="min-w-0">
                        <div className="text-xs text-muted-foreground">Публикация</div>
                        <p className="line-clamp-3 text-xs">{thread.caption}</p>
                      </div>
                    </div>
                  )}
                  <div className="rounded-lg bg-card p-2">
                    <div className="text-xs font-semibold">@{edit.ig_username ?? "клиент"}</div>
                    <p className="whitespace-pre-wrap">{edit.message}</p>
                  </div>
                  {thread?.items.map((it, i) => (
                    <div key={i} className={`ml-6 mt-2 rounded-lg p-2 ${it.mine ? "bg-primary/10" : "bg-card"}`}>
                      <div className="text-xs font-semibold">
                        @{it.author ?? "ответ"}
                        {it.at && <span className="ml-2 font-normal text-muted-foreground">{new Date(it.at).toLocaleString("ru-RU", { timeZone: BUSINESS_TZ })}</span>}
                      </div>
                      <p className="whitespace-pre-wrap">{it.text}</p>
                    </div>
                  ))}
                  {!threadLoading && thread && thread.items.length === 0 && edit.auto_reply && (
                    <div className="ml-6 mt-2 rounded-lg bg-primary/10 p-2">
                      <div className="text-xs font-semibold">🤖 Автоответ</div>
                      <p className="whitespace-pre-wrap">{edit.auto_reply}</p>
                    </div>
                  )}
                  {edit.auto_dm && (
                    <div className="ml-6 mt-2 rounded-lg bg-primary/10 p-2">
                      <div className="text-xs font-semibold">✉️ Бот написал в директ</div>
                      <p className="whitespace-pre-wrap">{edit.auto_dm}</p>
                    </div>
                  )}
                  {edit.auto_dm_error && !edit.auto_dm && (
                    <p className="ml-6 mt-2 text-xs text-destructive">В директ не отправлено: {edit.auto_dm_error}</p>
                  )}
                  {thread?.permalink && (
                    <Button asChild variant="outline" size="sm" className="mt-3">
                      <a href={thread.permalink} target="_blank" rel="noreferrer">
                        Открыть публикацию в Instagram <ExternalLink className="ml-1 h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                </>
              )}

              {edit.source === "ig_direct" && (
                <div className="flex max-h-80 flex-col gap-2 overflow-y-auto">
                  {thread?.items.map((it, i) => (
                    <div
                      key={i}
                      className={`max-w-[80%] rounded-2xl px-3 py-2 ${it.mine ? "self-end bg-primary/10" : "self-start bg-card"}`}
                    >
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        {it.mine ? `Ответ @${thread.account ?? "аккаунта"}` : `Клиент @${thread.username ?? edit.ig_username ?? "клиент"}`}
                      </div>
                      <p className="whitespace-pre-wrap">{it.text}</p>
                      {it.at && <div className="mt-0.5 text-[10px] text-muted-foreground">{new Date(it.at).toLocaleString("ru-RU", { timeZone: BUSINESS_TZ })}</div>}
                    </div>
                  ))}
                  {!threadLoading && (!thread || thread.items.length === 0) && (
                    <div className="self-start rounded-2xl bg-card px-3 py-2">{edit.message}</div>
                  )}
                </div>
              )}

              {edit.source === "ig_direct" && (
                <div className="mt-3 grid gap-2">
                  <Textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Ответ клиенту в директ"
                    aria-label="Ответ клиенту в директ"
                    maxLength={1000}
                    rows={2}
                    className="bg-card"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">После вашего ответа бот молчит в этой переписке 12 часов.</span>
                    <Button size="sm" disabled={replying || !reply.trim()} onClick={() => submitReply(edit.id)}>
                      {replying ? "Отправляю…" : "Отправить"}
                    </Button>
                  </div>
                </div>
              )}

              {threadLoading && <p className="mt-2 text-xs text-muted-foreground">Загружаю из Instagram…</p>}
              {thread?.error && <p className="mt-2 text-xs text-destructive">{thread.error}</p>}
            </div>
          )}
          <div className="grid gap-3">
            <Input placeholder="Имя" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Телефон" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input placeholder="Instagram ник" value={form.ig_username} onChange={(e) => setForm({ ...form, ig_username: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Select value={form.brand_id || "none"} onValueChange={(v) => setForm({ ...form, brand_id: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Бренд" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Без бренда</SelectItem>
                  {brands.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Сумма, ₸" inputMode="numeric" value={form.amount_kzt} onChange={(e) => setForm({ ...form, amount_kzt: e.target.value })} />
            </div>
            <Textarea placeholder="Сообщение клиента" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
            <Textarea placeholder="Заметка менеджера" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <Button variant="brand" onClick={save}>Сохранить</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
