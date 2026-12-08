import { BUSINESS_TZ } from "@/lib/month-range";
import { pageMeta } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo, Fragment } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  listUsers,
  setDashboardAccess,
  setUserRole,
  setUserBrand,
  createEmployee,
  deleteEmployee,
  getMetaIntegration,
  saveMetaToken,
  listMetaPages,
  listMetaFormsForPages,
  saveSelectedForms,
  getWhatsAppConfig,
  saveWhatsAppConfig,
  listCampaignMap,
  upsertCampaignMap,
  deleteCampaignMap,
  listUnmappedCampaigns,
  setAccountDefaultBrand,
  setAccountSyncEnabled,
  cleanupUnmappedMetaSpend,
  refreshMetaAccountPages,
  setPageDefaultBrand,
  hasMetaAppSecret,
  type MetaAdAccountRow,
} from "@/lib/admin.functions";
import {
  listAssigneesAdmin,
  createAssignee,
  updateAssignee,
  deleteAssignee,
  setAssigneeCredentials,
} from "@/lib/assignees.functions";
import { supabase } from "@/integrations/supabase/client";
import { useSessionProfile } from "@/lib/auth-hooks";
import { displayLoginFromProfile } from "@/lib/auth-login";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  Copy,
  ExternalLink,
  Facebook,
  MessageCircle,
  Trash2,
  Users,
  UserPlus,
  CheckCircle2,
  UserCheck,
  Dices,
} from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { META_WEBHOOK_VERIFY_TOKEN, webhookUrl } from "@/lib/app-url";

type Brand = Database["public"]["Tables"]["brands"]["Row"];

const CYR_TO_LAT: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

function translitLoginBase(name: string): string {
  const raw = name.trim().toLowerCase().split(/\s+/)[0] ?? "";
  let out = "";
  for (const ch of raw) {
    if (CYR_TO_LAT[ch] !== undefined) out += CYR_TO_LAT[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
  }
  out = out.replace(/[^a-z0-9]/g, "").slice(0, 12);
  return out.length >= 3 ? out : `user${Math.floor(100 + Math.random() * 900)}`;
}

function randomPassword(length = 10): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[bytes[i]! % alphabet.length];
  return out;
}

function generateAssigneeCredentials(name: string, existingLogin?: string | null) {
  const base = existingLogin?.trim() || translitLoginBase(name);
  const suffix = String(Math.floor(10 + Math.random() * 89));
  const login = existingLogin?.trim()
    ? existingLogin.trim().toLowerCase()
    : `${base}${suffix}`.slice(0, 20);
  return { login, password: randomPassword(10) };
}

export const Route = createFileRoute("/_authenticated/settings")({
  head: () =>
    pageMeta(
      "Настройки — Автодом Павлодар",
      "Настройки сотрудников и рекламных подключений CRM Автодом Павлодар.",
    ),
  component: SettingsPage,
});

function SettingsPage() {
  const { profile, loading } = useSessionProfile();
  if (loading) return <div className="container mx-auto p-6 text-muted-foreground">Загрузка…</div>;
  if (!profile?.roles.includes("admin")) {
    return (
      <div className="container mx-auto p-6 text-destructive">
        Раздел доступен только администратору.
      </div>
    );
  }
  return (
    <div className="container mx-auto px-3 py-4 sm:px-4 sm:py-8">
      <div className="mb-4 sm:mb-5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Настройки</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Пользователи, ответственные, интеграции и привязка кампаний к брендам.
        </p>
      </div>
      <Tabs defaultValue="users">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="users" className="text-xs sm:text-sm">
            <Users className="mr-1 h-4 w-4" />
            Пользователи
          </TabsTrigger>
          <TabsTrigger value="assignees" className="text-xs sm:text-sm">
            <UserCheck className="mr-1 h-4 w-4" />
            Ответственные
          </TabsTrigger>
          <TabsTrigger value="meta" className="text-xs sm:text-sm">
            <Facebook className="mr-1 h-4 w-4" />
            Meta
          </TabsTrigger>
          <TabsTrigger value="whatsapp" className="text-xs sm:text-sm">
            <MessageCircle className="mr-1 h-4 w-4" />
            WhatsApp
          </TabsTrigger>
          <TabsTrigger value="campaigns" className="text-xs sm:text-sm">
            Кампании
          </TabsTrigger>
        </TabsList>
        <TabsContent value="users">
          <UsersTab />
        </TabsContent>
        <TabsContent value="assignees">
          <AssigneesTab />
        </TabsContent>
        <TabsContent value="meta">
          <MetaTab />
        </TabsContent>
        <TabsContent value="whatsapp">
          <WhatsAppTab />
        </TabsContent>
        <TabsContent value="campaigns">
          <CampaignsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ============================= USERS ============================= */
function UsersTab() {
  const { profile } = useSessionProfile();
  const call = useServerFn(listUsers);
  const setAccess = useServerFn(setDashboardAccess);
  const setRole = useServerFn(setUserRole);
  const setBrand = useServerFn(setUserBrand);
  const create = useServerFn(createEmployee);
  const del = useServerFn(deleteEmployee);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listUsers>>>([]);
  const [brands, setBrands] = useState<Array<{ id: string; name: string; color: string }>>([]);
  const [form, setForm] = useState({
    login: "",
    password: "",
    full_name: "",
    role: "manager" as "admin" | "marketer" | "manager",
    brand_id: "" as string,
  });
  const [creating, setCreating] = useState(false);

  async function load() {
    try {
      setRows(await call());
    } catch (err) {
      toast.error((err as Error).message || "Не удалось загрузить пользователей");
    }
  }
  useEffect(() => {
    load();
    supabase
      .from("brands")
      .select("id, name, color")
      .order("sort_order")
      .then(({ data }) => {
        setBrands(data ?? []);
      });
  }, []);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await create({
        data: {
          login: form.login,
          password: form.password,
          full_name: form.full_name,
          role: form.role,
          brand_id: form.role === "admin" ? null : form.brand_id ? form.brand_id : null,
        },
      });
      toast.success("Сотрудник создан");
      setForm({ login: "", password: "", full_name: "", role: "manager", brand_id: "" });
      load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function onDelete(id: string, label: string) {
    if (!confirm(`Удалить пользователя ${label}?`)) return;
    try {
      await del({ data: { user_id: id } });
      toast.success("Удалено");
      load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const roleLabels: Record<string, string> = {
    admin: "Админ",
    marketer: "Маркетолог",
    manager: "Менеджер",
  };

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            Добавить сотрудника
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onCreate} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
            <div>
              <Label>Имя</Label>
              <Input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>
            <div>
              <Label>Логин</Label>
              <Input
                required
                autoComplete="off"
                placeholder="ivanov"
                value={form.login}
                onChange={(e) => setForm({ ...form, login: e.target.value })}
              />
            </div>
            <div>
              <Label>Пароль</Label>
              <Input
                required
                minLength={8}
                type="text"
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div>
              <Label>Роль</Label>
              <Select
                value={form.role}
                onValueChange={(v) =>
                  setForm({
                    ...form,
                    role: v as typeof form.role,
                    brand_id: v === "admin" ? "" : form.brand_id,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Админ</SelectItem>
                  <SelectItem value="marketer">Маркетолог</SelectItem>
                  <SelectItem value="manager">Менеджер</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Бренд</Label>
              <Select
                value={form.brand_id || "__none__"}
                onValueChange={(v) => setForm({ ...form, brand_id: v === "__none__" ? "" : v })}
                disabled={form.role === "admin"}
              >
                <SelectTrigger>
                  <SelectValue placeholder={form.role === "admin" ? "Все бренды" : "Выберите"} />
                </SelectTrigger>
                <SelectContent>
                  {form.role !== "manager" && <SelectItem value="__none__">Все бренды</SelectItem>}
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={creating}>
              {creating ? "Создаём…" : "Создать"}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground mt-2">
            Вход по логину и паролю. Админ видит все бренды. Менеджеру обязателен бренд — он увидит
            только свои заявки и статистику. Маркетолог без бренда — все бренды; с брендом — только
            свой.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Сотрудники</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Пользователь</TableHead>
                  <TableHead>Бренд</TableHead>
                  <TableHead>Менеджер</TableHead>
                  <TableHead>Маркетолог</TableHead>
                  <TableHead>Админ</TableHead>
                  <TableHead>Аналитика</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((u) => {
                  const isAdminRow = u.roles.includes("admin");
                  const isMarketerRow = u.roles.includes("marketer");
                  const dashByRole = isAdminRow || isMarketerRow;
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="font-medium">
                          {u.full_name || displayLoginFromProfile(u.login, u.email)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {displayLoginFromProfile(u.login, u.email)} ·{" "}
                          {u.roles.map((r) => roleLabels[r] ?? r).join(", ") || "—"}
                        </div>
                      </TableCell>
                      <TableCell>
                        {isAdminRow ? (
                          <span className="text-xs text-muted-foreground">Все</span>
                        ) : (
                          <Select
                            value={u.brand_id ?? "__none__"}
                            onValueChange={async (v) => {
                              try {
                                await setBrand({
                                  data: { user_id: u.id, brand_id: v === "__none__" ? null : v },
                                });
                                toast.success("Бренд обновлён");
                                load();
                              } catch (err) {
                                toast.error((err as Error).message);
                              }
                            }}
                          >
                            <SelectTrigger className="h-8 w-[130px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">Все бренды</SelectItem>
                              {brands.map((b) => (
                                <SelectItem key={b.id} value={b.id}>
                                  {b.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </TableCell>
                      {(["manager", "marketer", "admin"] as const).map((role) => (
                        <TableCell key={role}>
                          <Switch
                            checked={u.roles.includes(role)}
                            onCheckedChange={async (v) => {
                              try {
                                await setRole({ data: { user_id: u.id, role, enabled: v } });
                                toast.success("Роль обновлена");
                                load();
                              } catch (err) {
                                toast.error((err as Error).message || "Не удалось обновить роль");
                              }
                            }}
                          />
                        </TableCell>
                      ))}
                      <TableCell>
                        {dashByRole ? (
                          <span className="text-xs text-muted-foreground">по роли</span>
                        ) : (
                          <Switch
                            checked={u.dashboard_access}
                            onCheckedChange={async (v) => {
                              try {
                                await setAccess({ data: { user_id: u.id, value: v } });
                                toast.success("Доступ обновлён");
                                load();
                              } catch (err) {
                                toast.error((err as Error).message || "Не удалось обновить доступ");
                              }
                            }}
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        {profile?.user.id !== u.id && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              onDelete(u.id, displayLoginFromProfile(u.login, u.email))
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================= ASSIGNEES ============================= */
function AssigneesTab() {
  const list = useServerFn(listAssigneesAdmin);
  const create = useServerFn(createAssignee);
  const update = useServerFn(updateAssignee);
  const del = useServerFn(deleteAssignee);
  const setCreds = useServerFn(setAssigneeCredentials);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listAssigneesAdmin>>>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [name, setName] = useState("");
  const [brandId, setBrandId] = useState<string>("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [credDraft, setCredDraft] = useState<Record<string, { login: string; password: string }>>(
    {},
  );
  const [issuingId, setIssuingId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{
    name: string;
    login: string;
    password: string;
  } | null>(null);

  async function load() {
    try {
      const [assignees, brandRes] = await Promise.all([
        list(),
        supabase.from("brands").select("*").order("sort_order"),
      ]);
      setRows(assignees);
      setBrands(brandRes.data ?? []);
      if (!brandId && brandRes.data?.[0]) setBrandId(brandRes.data[0].id);
    } catch (err) {
      toast.error((err as Error).message || "Не удалось загрузить ответственных");
    }
  }

  useEffect(() => {
    load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  async function issueCredentials(
    assigneeId: string,
    assigneeName: string,
    nextLogin: string,
    nextPassword: string,
  ) {
    setIssuingId(assigneeId);
    try {
      const res = await setCreds({
        data: { id: assigneeId, login: nextLogin, password: nextPassword },
      });
      const savedLogin = res.login;
      const savedPassword = res.password_once;
      setRevealed({ name: assigneeName, login: savedLogin, password: savedPassword });
      setCredDraft((prev) => ({
        ...prev,
        [assigneeId]: { login: savedLogin, password: "" },
      }));
      toast.success(`Вход сохранён: ${savedLogin}`);
      await load();
      return true;
    } catch (err) {
      toast.error((err as Error).message);
      return false;
    } finally {
      setIssuingId(null);
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!brandId) return;
    setSaving(true);
    try {
      const res = await create({
        data: { name, brand_id: brandId, login, password },
      });
      setRevealed({ name, login: res.login, password: res.password_once });
      toast.success(`Добавлен · вход: ${res.login}`);
      setName("");
      setLogin("");
      setPassword("");
      load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5" />
            Добавить ответственного
          </CardTitle>
        </CardHeader>
        <CardContent>
          {revealed && (
            <div className="mb-4 rounded-lg border border-brand/40 bg-brand/5 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Сохраните пароль для «{revealed.name}» — повторно не покажем
                  </p>
                  <p className="mt-2 font-mono text-sm">
                    Логин: <b>{revealed.login}</b>
                    <br />
                    Пароль: <b>{revealed.password}</b>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Вход на странице авторизации CRM — только логин (без @email).
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const text = `Логин: ${revealed.login}\nПароль: ${revealed.password}`;
                      try {
                        await navigator.clipboard.writeText(text);
                        toast.success("Скопировано");
                      } catch {
                        toast.error("Не удалось скопировать");
                      }
                    }}
                  >
                    Копировать
                  </Button>
                  <Button type="button" size="sm" onClick={() => setRevealed(null)}>
                    Закрыть
                  </Button>
                </div>
              </div>
            </div>
          )}
          <form
            onSubmit={onCreate}
            className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5 xl:items-end"
          >
            <div>
              <Label>Имя</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Жанжигитов Алдияр"
              />
            </div>
            <div>
              <Label>Бренд</Label>
              <Select value={brandId} onValueChange={setBrandId}>
                <SelectTrigger>
                  <SelectValue placeholder="Выберите бренд" />
                </SelectTrigger>
                <SelectContent>
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: b.color }}
                        />
                        {b.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Логин</Label>
              <Input
                required
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="aldiyar"
                autoComplete="off"
              />
            </div>
            <div>
              <Label>Пароль</Label>
              <div className="flex gap-1.5">
                <Input
                  required
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="мин. 8 символов"
                  autoComplete="new-password"
                  minLength={8}
                  className="font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0 px-2"
                  title="Сгенерировать логин и пароль"
                  onClick={() => {
                    const gen = generateAssigneeCredentials(name, login || undefined);
                    setLogin(gen.login);
                    setPassword(gen.password);
                    toast.message("Сгенерировано — нажмите «Добавить», чтобы сохранить вход");
                  }}
                >
                  <Dices className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <Button type="submit" disabled={saving || !brandId || password.length < 8}>
              {saving ? "Добавляем…" : "Добавить"}
            </Button>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">
            Вход в CRM по логину и паролю (без почты). У существующего сотрудника кубик сразу
            создаёт вход в Auth. Пароль после сохранения показывается один раз.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Список ответственных</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Имя</TableHead>
                  <TableHead>Бренд</TableHead>
                  <TableHead>Логин / пароль</TableHead>
                  <TableHead>Активен</TableHead>
                  <TableHead className="w-[100px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      Пока никого нет — добавьте первого ответственного выше.
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((r) => {
                  const draft = credDraft[r.id] ?? { login: r.login ?? "", password: "" };
                  const dirty = draft.password.length >= 8;
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Input
                          defaultValue={r.name}
                          className="h-8 max-w-[220px]"
                          onBlur={async (e) => {
                            const next = e.target.value.trim();
                            if (!next || next === r.name) return;
                            try {
                              await update({ data: { id: r.id, name: next } });
                              toast.success("Имя обновлено");
                              load();
                            } catch (err) {
                              toast.error((err as Error).message);
                            }
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <Select
                          value={r.brand_id}
                          onValueChange={async (v) => {
                            try {
                              await update({ data: { id: r.id, brand_id: v } });
                              toast.success("Бренд обновлён");
                              load();
                            } catch (err) {
                              toast.error((err as Error).message);
                            }
                          }}
                        >
                          <SelectTrigger className="h-8 w-[140px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {brands.map((b) => (
                              <SelectItem key={b.id} value={b.id}>
                                {b.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <div className="flex min-w-[260px] flex-col gap-1.5 sm:min-w-0 sm:flex-row sm:flex-wrap sm:items-center">
                          <Input
                            className="h-9 w-full font-mono sm:h-8 sm:w-[110px]"
                            placeholder="логин"
                            value={draft.login}
                            onChange={(e) =>
                              setCredDraft((prev) => ({
                                ...prev,
                                [r.id]: { ...draft, login: e.target.value },
                              }))
                            }
                          />
                          <Input
                            className="h-9 w-full font-mono sm:h-8 sm:w-[120px]"
                            type="text"
                            placeholder={r.has_login ? "новый пароль" : "пароль"}
                            value={draft.password}
                            onChange={(e) =>
                              setCredDraft((prev) => ({
                                ...prev,
                                [r.id]: { ...draft, password: e.target.value },
                              }))
                            }
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="default"
                              className="h-9 px-2 sm:h-8"
                              title="Сгенерировать и сразу сохранить вход"
                              disabled={issuingId === r.id}
                              onClick={async () => {
                                const gen = generateAssigneeCredentials(
                                  r.name,
                                  draft.login || r.login,
                                );
                                setCredDraft((prev) => ({
                                  ...prev,
                                  [r.id]: { login: gen.login, password: gen.password },
                                }));
                                await issueCredentials(r.id, r.name, gen.login, gen.password);
                              }}
                            >
                              <Dices className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant={dirty ? "default" : "outline"}
                              className="h-9 sm:h-8"
                              disabled={
                                !draft.login || draft.password.length < 8 || issuingId === r.id
                              }
                              onClick={() =>
                                issueCredentials(r.id, r.name, draft.login, draft.password)
                              }
                            >
                              {issuingId === r.id ? "…" : r.has_login ? "Сменить" : "Выдать"}
                            </Button>
                            {r.has_login ? (
                              <span className="text-[10px] text-success">
                                логин: {r.login ?? "есть"}
                              </span>
                            ) : dirty ? (
                              <span className="text-[10px] text-amber-600">не сохранено</span>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">нет входа</span>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={r.is_active}
                          onCheckedChange={async (v) => {
                            try {
                              await update({ data: { id: r.id, is_active: v } });
                              toast.success(v ? "Активен" : "Скрыт из списка");
                              load();
                            } catch (err) {
                              toast.error((err as Error).message);
                            }
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={async () => {
                            if (!confirm(`Удалить «${r.name}» и его вход в CRM?`)) return;
                            try {
                              await del({ data: { id: r.id } });
                              toast.success("Удалено");
                              load();
                            } catch (err) {
                              toast.error((err as Error).message);
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================= META ============================= */

type FieldTarget = "ignore" | "name" | "phone" | "interest" | "city" | "comment";
type Question = { key: string; label: string; type?: string };
type FormWithQuestions = {
  id: string;
  name: string;
  status: string;
  page_id: string;
  page_name: string;
  questions: Question[];
};
type SavedForm = {
  form_id: string;
  form_name?: string;
  page_id?: string;
  page_name?: string;
  brand_id: string | null;
  field_map?: Record<string, FieldTarget>;
};

function autoTarget(q: Question): FieldTarget {
  const t = (q.type ?? "").toUpperCase();
  const l = q.label.toLowerCase();
  if (
    t === "FULL_NAME" ||
    t === "FIRST_NAME" ||
    t === "LAST_NAME" ||
    l.includes("имя") ||
    l.includes("name")
  )
    return "name";
  if (t === "PHONE" || t === "PHONE_NUMBER" || l.includes("телефон") || l.includes("phone"))
    return "phone";
  if (
    l.includes("модель") ||
    l.includes("vehicle") ||
    l.includes("авто") ||
    l.includes("model") ||
    l.includes("car")
  )
    return "interest";
  if (l.includes("город") || l.includes("city") || l.includes("қала")) return "city";
  return "ignore";
}

function MetaTab() {
  const getIntg = useServerFn(getMetaIntegration);
  const saveToken = useServerFn(saveMetaToken);
  const listPages = useServerFn(listMetaPages);
  const listForms = useServerFn(listMetaFormsForPages);
  const saveForms = useServerFn(saveSelectedForms);
  const refreshPagesFn = useServerFn(refreshMetaAccountPages);
  const setPageBrandFn = useServerFn(setPageDefaultBrand);
  const checkAppSecret = useServerFn(hasMetaAppSecret);

  const [intg, setIntg] = useState<Awaited<ReturnType<typeof getMetaIntegration>>>(null);
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [refreshingPages, setRefreshingPages] = useState(false);
  const [appSecretOk, setAppSecretOk] = useState<boolean | null>(null);

  // Wizard state
  const [selectedAccount, setSelectedAccount] = useState<string>("");
  const [pages, setPages] = useState<Array<{ id: string; name: string }>>([]);
  const [loadingPages, setLoadingPages] = useState(false);
  const [selectedPages, setSelectedPages] = useState<Record<string, boolean>>({});
  const [forms, setForms] = useState<FormWithQuestions[]>([]);
  const [loadingForms, setLoadingForms] = useState(false);

  // Per-form config (brand + field map)
  const [formCfg, setFormCfg] = useState<
    Record<string, { brand_id: string; field_map: Record<string, FieldTarget> }>
  >({});

  async function load() {
    const [i, br, secret] = await Promise.all([
      getIntg(),
      supabase.from("brands").select("*").order("sort_order"),
      checkAppSecret().catch(() => ({ configured: false })),
    ]);
    setIntg(i);
    setBrands(br.data ?? []);
    setAppSecretOk(secret.configured);
  }
  useEffect(() => {
    load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  const accounts = useMemo(() => (intg?.ad_accounts as MetaAdAccountRow[] | null) ?? [], [intg]);
  const setAccBrand = useServerFn(setAccountDefaultBrand);
  const setAccSync = useServerFn(setAccountSyncEnabled);
  const cleanupSpend = useServerFn(cleanupUnmappedMetaSpend);
  const [cleaningSpend, setCleaningSpend] = useState(false);

  async function updateAccBrand(accountId: string, brandId: string | null) {
    try {
      const res = await setAccBrand({ data: { account_id: accountId, brand_id: brandId } });
      toast.success(`Обновлено кампаний: ${res.updated_campaigns}`);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function toggleAccSync(accountId: string, enabled: boolean) {
    try {
      await setAccSync({ data: { account_id: accountId, enabled } });
      toast.success(enabled ? "Кабинет включён в CRM" : "Кабинет исключён — расходы удалены");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function runCleanupSpend() {
    if (!confirm("Удалить расходы из кабинетов без привязки к бренду (чужие кабинеты на токене)?"))
      return;
    setCleaningSpend(true);
    try {
      const res = await cleanupSpend();
      toast.success(
        `Удалено строк: ${res.deleted_rows}, отключено кабинетов: ${res.disabled_accounts.length}`,
      );
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCleaningSpend(false);
    }
  }
  async function refreshAccountPages() {
    setRefreshingPages(true);
    try {
      await refreshPagesFn();
      toast.success("Страницы кабинетов загружены");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setRefreshingPages(false);
    }
  }
  async function updatePageBrand(accountId: string, pageId: string, brandId: string | null) {
    try {
      const res = await setPageBrandFn({
        data: { account_id: accountId, page_id: pageId, brand_id: brandId },
      });
      toast.success(`Обновлено кампаний: ${res.updated_campaigns}`);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const needsPageRefresh = intg?.access_token && accounts.some((a) => !a.pages?.length);
  useEffect(() => {
    if (needsPageRefresh && !refreshingPages) {
      refreshAccountPages();
    }
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [needsPageRefresh]);
  const savedForms = useMemo(() => (intg?.selected_forms as SavedForm[] | null) ?? [], [intg]);

  async function submitToken(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = token.trim();
    if (trimmed.length < 20) {
      toast.error(
        "Токен слишком короткий. Вставьте полный User/System User Access Token из Meta Business Suite (обычно 100+ символов).",
      );
      return;
    }
    setSaving(true);
    try {
      await saveToken({ data: { access_token: trimmed } });
      toast.success("Meta подключён, кабинеты загружены");
      setToken("");
      load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function loadPages() {
    if (!selectedAccount) return;
    setLoadingPages(true);
    setPages([]);
    setForms([]);
    setSelectedPages({});
    try {
      const list = await listPages({ data: { ad_account_id: selectedAccount } });
      setPages(list);
      if (list.length === 0) toast.info("Страницы не найдены для кабинета");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoadingPages(false);
    }
  }

  async function loadForms() {
    const ids = Object.entries(selectedPages)
      .filter(([, v]) => v)
      .map(([k]) => k);
    if (ids.length === 0) {
      toast.error("Выберите хотя бы одну страницу");
      return;
    }
    setLoadingForms(true);
    try {
      const res = await listForms({ data: { page_ids: ids } });
      const list = res.forms;
      setForms(list);
      if (res.rate_limited) {
        toast.error(
          "Meta временно ограничила запросы (лимит приложения). Подождите 5–10 минут и попробуйте снова.",
        );
      } else if (res.errors.length > 0) {
        toast.warning(res.errors.join("; "));
      }
      if (list.length === 0 && !res.rate_limited && res.errors.length === 0) {
        toast.info(
          "Формы не найдены. Проверьте, что у страниц есть Lead Ads формы и токен имеет доступ к странице.",
        );
      }
      // seed config from saved or auto-detect
      const savedByForm = new Map(savedForms.map((s) => [s.form_id, s]));
      const seed: typeof formCfg = {};
      for (const f of list) {
        const saved = savedByForm.get(f.id);
        const fm: Record<string, FieldTarget> = {};
        for (const q of f.questions) fm[q.key] = saved?.field_map?.[q.key] ?? autoTarget(q);
        seed[f.id] = { brand_id: saved?.brand_id ?? "", field_map: fm };
      }
      setFormCfg(seed);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoadingForms(false);
    }
  }

  async function saveAll() {
    const payload: SavedForm[] = forms
      .filter((f) => formCfg[f.id]?.brand_id)
      .map((f) => ({
        form_id: f.id,
        form_name: f.name,
        page_id: f.page_id,
        page_name: f.page_name,
        brand_id: formCfg[f.id].brand_id,
        field_map: formCfg[f.id].field_map,
      }));
    if (payload.length === 0) {
      toast.error("Назначьте бренд хотя бы одной форме");
      return;
    }
    await saveForms({ data: { forms: payload } });
    toast.success(`Сохранено форм: ${payload.length}`);
    load();
  }

  async function removeForm(formId: string) {
    if (!confirm("Удалить форму из списка? Она перестанет собираться в CRM.")) return;
    setForms((prev) => prev.filter((f) => f.id !== formId));
    setFormCfg((prev) => {
      const next = { ...prev };
      delete next[formId];
      return next;
    });
    // if the form was saved — persist the pruned saved list immediately
    if (savedForms.some((s) => s.form_id === formId)) {
      const pruned = savedForms.filter((s) => s.form_id !== formId);
      try {
        await saveForms({ data: { forms: pruned } });
        toast.success("Форма удалена");
        load();
      } catch (e) {
        toast.error((e as Error).message);
      }
    } else {
      toast.success("Форма убрана из списка");
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Facebook / Meta — подключение</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {intg?.connected_at && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Подключено {new Date(intg.connected_at).toLocaleString("ru-RU", { timeZone: BUSINESS_TZ })} · Meta User ID:{" "}
                {intg.meta_user_id} · кабинетов: {accounts.length}
              </span>
            </div>
          )}
          <form onSubmit={submitToken} className="space-y-2">
            <Label>Долгоживущий User Access Token</Label>
            <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="EAAG…" />
            <p className="text-xs text-muted-foreground">
              Нужны права <code>leads_retrieval</code>, <code>ads_read</code>,{" "}
              <code>pages_show_list</code>, <code>pages_manage_metadata</code>.
            </p>
            <Button type="submit" disabled={saving}>
              {saving ? "Проверка…" : intg?.access_token ? "Обновить токен" : "Подключить FB токен"}
            </Button>
          </form>
          <div className="space-y-1.5 rounded-lg border border-border/70 bg-secondary/50 p-3 text-xs">
            <div className="font-semibold">Webhook Meta Lead Ads (production):</div>
            <CopyRow value={webhookUrl("/api/public/webhooks/meta-leads")} />
            <div className="font-semibold mt-2">Verify Token (скопируйте в Meta → Webhooks):</div>
            <CopyRow value={META_WEBHOOK_VERIFY_TOKEN} />
            <div className="text-muted-foreground mt-1">
              Подпишитесь на поле <code className="rounded bg-background px-1">leadgen</code> для
              объекта <code className="rounded bg-background px-1">Page</code>.
            </div>
            <div
              className={`mt-2 rounded-md px-2 py-1.5 text-xs ${appSecretOk ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}
            >
              {appSecretOk === null
                ? "Проверяем App Secret…"
                : appSecretOk
                  ? "✓ META_APP_SECRET задан — вебхук будет принимать лиды."
                  : "⚠ META_APP_SECRET не задан. Добавьте секрет в настройках проекта, иначе вебхук будет возвращать 500."}
            </div>
          </div>
        </CardContent>
      </Card>

      {savedForms.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Подключённые формы ({savedForms.length})</CardTitle>
            <p className="text-sm text-muted-foreground">
              Формы, из которых уже собираются лиды. Можно сменить бренд или удалить.
            </p>
          </CardHeader>
          <CardContent className="space-y-2">
            {savedForms.map((s) => (
              <div
                key={s.form_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{s.form_name}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {s.page_name} · form {s.form_id}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-xs">Бренд</Label>
                  <Select
                    value={s.brand_id || "none"}
                    onValueChange={async (v) => {
                      const next = savedForms
                        .map((x) =>
                          x.form_id === s.form_id ? { ...x, brand_id: v === "none" ? "" : v } : x,
                        )
                        .filter((x) => x.brand_id);
                      try {
                        await saveForms({ data: { forms: next } });
                        toast.success("Бренд обновлён");
                        load();
                      } catch (e) {
                        toast.error((e as Error).message);
                      }
                    }}
                  >
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— не собирать —</SelectItem>
                      {brands.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Удалить форму"
                    onClick={async () => {
                      if (!confirm(`Удалить форму «${s.form_name}» из CRM?`)) return;
                      const next = savedForms.filter((x) => x.form_id !== s.form_id);
                      try {
                        await saveForms({ data: { forms: next } });
                        toast.success("Форма удалена");
                        load();
                      } catch (e) {
                        toast.error((e as Error).message);
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {intg?.access_token && accounts.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Рекламные кабинеты и бренды</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
                  В одном кабинете Meta может быть несколько Facebook-страниц (Toyota, Lexus, АСП и
                  т.д.). Привяжите каждую страницу к бренду — расход и заявки кампаний с этой
                  страницы попадут в нужный дашборд. Кабинеты без бренда (чужие на токене) не должны
                  учитываться в CRM — выключите их или нажмите «Очистить чужие расходы».
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={runCleanupSpend}
                  disabled={cleaningSpend}
                >
                  {cleaningSpend ? "Очистка…" : "Очистить чужие расходы"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={refreshAccountPages}
                  disabled={refreshingPages}
                >
                  {refreshingPages ? "Загрузка…" : "Обновить страницы"}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Кабинет / страница</TableHead>
                  <TableHead>ID</TableHead>
                  <TableHead className="w-[220px]">Бренд</TableHead>
                  <TableHead className="w-[100px]">В CRM</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.map((a) => {
                  const hasBrand =
                    !!a.default_brand_id || (a.pages ?? []).some((p) => !!p.default_brand_id);
                  const inCrm = a.sync_enabled !== false && hasBrand;
                  return (
                    <Fragment key={a.id}>
                      <TableRow key={a.id} className={inCrm ? "bg-muted/30" : "bg-destructive/5"}>
                        <TableCell className="font-medium">
                          {a.name}
                          {!hasBrand && (
                            <div className="text-[10px] font-normal text-destructive">
                              нет бренда — не синхронизируется
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{a.id}</TableCell>
                        <TableCell>
                          <Select
                            value={a.default_brand_id ?? "none"}
                            onValueChange={(v) => updateAccBrand(a.id, v === "none" ? null : v)}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Запасной бренд" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">— Запасной: не привязан —</SelectItem>
                              {brands.map((b) => (
                                <SelectItem key={b.id} value={b.id}>
                                  {b.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={a.sync_enabled !== false && hasBrand}
                            disabled={!hasBrand && a.sync_enabled === false}
                            onCheckedChange={(v) => {
                              if (v && !hasBrand) {
                                toast.error("Сначала привяжите бренд кабинета или страницы");
                                return;
                              }
                              void toggleAccSync(a.id, v);
                            }}
                          />
                        </TableCell>
                      </TableRow>
                      {(a.pages ?? []).length === 0 ? (
                        <TableRow key={`${a.id}-empty`}>
                          <TableCell colSpan={4} className="pl-8 text-sm text-muted-foreground">
                            Страницы не загружены — нажмите «Обновить страницы»
                          </TableCell>
                        </TableRow>
                      ) : (
                        (a.pages ?? []).map((p) => (
                          <TableRow key={`${a.id}-${p.id}`}>
                            <TableCell className="pl-8">
                              <span className="text-muted-foreground mr-1">↳</span>
                              {p.name}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">{p.id}</TableCell>
                            <TableCell>
                              <Select
                                value={p.default_brand_id ?? "none"}
                                onValueChange={(v) =>
                                  updatePageBrand(a.id, p.id, v === "none" ? null : v)
                                }
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Не привязан" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">— Не привязан —</SelectItem>
                                  {brands.map((b) => (
                                    <SelectItem key={b.id} value={b.id}>
                                      {b.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell />
                          </TableRow>
                        ))
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {intg?.access_token && (
        <Card>
          <CardHeader>
            <CardTitle>Добавить / изменить формы</CardTitle>
            <p className="text-sm text-muted-foreground">
              Шаг 1 · Выберите рекламный кабинет, чтобы загрузить страницы и формы.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Select value={selectedAccount} onValueChange={setSelectedAccount}>
                <SelectTrigger className="w-[360px]">
                  <SelectValue placeholder="Выберите кабинет" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name} ({a.id})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={loadPages} disabled={!selectedAccount || loadingPages}>
                {loadingPages ? "Загрузка…" : "Загрузить страницы"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {pages.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Шаг 2 · Страницы кабинета</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {pages.map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-2 rounded-md border border-border p-2 cursor-pointer hover:bg-accent/50"
                >
                  <Checkbox
                    checked={!!selectedPages[p.id]}
                    onCheckedChange={(v) => setSelectedPages((s) => ({ ...s, [p.id]: !!v }))}
                  />
                  <div>
                    <div className="text-sm font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground">{p.id}</div>
                  </div>
                </label>
              ))}
            </div>
            <Button onClick={loadForms} disabled={loadingForms}>
              {loadingForms ? "Загрузка форм…" : "Загрузить формы выбранных страниц"}
            </Button>
          </CardContent>
        </Card>
      )}

      {forms.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Шаг 3 · Формы и маппинг полей</CardTitle>
            <p className="text-sm text-muted-foreground">
              Для каждой формы: выберите бренд и сопоставьте поля Meta с полями CRM. Формы без
              бренда не сохраняются.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {forms.map((f) => {
              const cfg = formCfg[f.id];
              if (!cfg) return null;
              return (
                <div key={f.id} className="rounded-md border border-border p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">
                        {f.name} <span className="text-xs text-muted-foreground">· {f.status}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {f.page_name} · form {f.id}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs">Бренд</Label>
                      <Select
                        value={cfg.brand_id || "none"}
                        onValueChange={(v) =>
                          setFormCfg((s) => ({
                            ...s,
                            [f.id]: { ...s[f.id], brand_id: v === "none" ? "" : v },
                          }))
                        }
                      >
                        <SelectTrigger className="w-[220px]">
                          <SelectValue placeholder="Не собирать" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— не собирать —</SelectItem>
                          {brands.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {b.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => removeForm(f.id)}
                        title="Удалить форму из списка"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  {f.questions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Форма без пользовательских полей.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Поле Meta</TableHead>
                          <TableHead>Тип</TableHead>
                          <TableHead>Поле CRM</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {f.questions.map((q) => (
                          <TableRow key={q.key}>
                            <TableCell>
                              <div className="text-sm">{q.label}</div>
                              <div className="text-xs text-muted-foreground font-mono">{q.key}</div>
                            </TableCell>
                            <TableCell className="text-xs">{q.type ?? "—"}</TableCell>
                            <TableCell>
                              <Select
                                value={cfg.field_map[q.key] ?? "ignore"}
                                onValueChange={(v) =>
                                  setFormCfg((s) => ({
                                    ...s,
                                    [f.id]: {
                                      ...s[f.id],
                                      field_map: {
                                        ...s[f.id].field_map,
                                        [q.key]: v as FieldTarget,
                                      },
                                    },
                                  }))
                                }
                              >
                                <SelectTrigger className="w-[200px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ignore">— игнорировать —</SelectItem>
                                  <SelectItem value="name">Имя (name)</SelectItem>
                                  <SelectItem value="phone">Телефон (phone)</SelectItem>
                                  <SelectItem value="interest">
                                    Модель / интерес (interest)
                                  </SelectItem>
                                  <SelectItem value="city">Город (city)</SelectItem>
                                  <SelectItem value="comment">В комментарий</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              );
            })}
            <Button onClick={saveAll}>Сохранить конфигурацию форм</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* ============================= WHATSAPP (Green API) ============================= */
const DEFAULT_GREEN_HOST = "https://api.green-api.com";

function WhatsAppTab() {
  const get = useServerFn(getWhatsAppConfig);
  const save = useServerFn(saveWhatsAppConfig);
  const [cfg, setCfg] = useState<Awaited<ReturnType<typeof getWhatsAppConfig>>>(null);
  const [brands, setBrands] = useState<Brand[]>([]);
  // Поля Green API хранятся в существующих колонках:
  //   id_instance → phone_number_id, api_token → access_token,
  //   api_host → waba_id, webhook_token → verify_token.
  const [form, setForm] = useState({
    id_instance: "",
    api_token: "",
    api_host: DEFAULT_GREEN_HOST,
    webhook_token: "",
    default_brand_id: "",
  });
  const [saving, setSaving] = useState(false);

  async function load() {
    const c = await get();
    setCfg(c);
    if (c)
      setForm({
        id_instance: c.phone_number_id ?? "",
        api_token: c.access_token ?? "",
        api_host: c.waba_id || DEFAULT_GREEN_HOST,
        webhook_token: c.verify_token ?? "",
        default_brand_id: c.default_brand_id ?? "",
      });
    const { data: br } = await supabase.from("brands").select("*").order("sort_order");
    setBrands(br ?? []);
  }
  useEffect(() => {
    load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await save({
        data: {
          phone_number_id: form.id_instance.trim(),
          access_token: form.api_token.trim(),
          waba_id: (form.api_host.trim() || DEFAULT_GREEN_HOST).replace(/\/+$/, ""),
          verify_token: form.webhook_token.trim(),
          default_brand_id: form.default_brand_id || null,
        },
      });
      toast.success("WhatsApp (Green API) сохранён");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const webhookUrlGreen = webhookUrl("/api/public/webhooks/whatsapp");

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-success" />
            WhatsApp через Green API
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Подключение обычного номера WhatsApp через сервис Green API — без Meta WABA и модерации.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {cfg?.connected_at && (
            <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> Настроено{" "}
              {new Date(cfg.connected_at).toLocaleString("ru-RU", { timeZone: BUSINESS_TZ })}
            </div>
          )}
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label>ID инстанса (idInstance)</Label>
              <Input
                required
                placeholder="1101000001"
                value={form.id_instance}
                onChange={(e) => setForm({ ...form, id_instance: e.target.value })}
              />
            </div>
            <div>
              <Label>API токен инстанса (apiTokenInstance)</Label>
              <Input
                required
                placeholder="a1b2c3d4e5f6…"
                value={form.api_token}
                onChange={(e) => setForm({ ...form, api_token: e.target.value })}
              />
            </div>
            <div>
              <Label>Хост API (apiUrl)</Label>
              <Input
                placeholder={DEFAULT_GREEN_HOST}
                value={form.api_host}
                onChange={(e) => setForm({ ...form, api_host: e.target.value })}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Обычно {DEFAULT_GREEN_HOST}. Иногда инстансу выдаётся региональный хост вида
                https://7105.api.greenapi.com — тогда впишите его.
              </p>
            </div>
            <div>
              <Label>Токен вебхука (необязательно)</Label>
              <Input
                placeholder="произвольная строка"
                value={form.webhook_token}
                onChange={(e) => setForm({ ...form, webhook_token: e.target.value })}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Если задан — Green API шлёт его в заголовке Authorization, а мы проверяем.
              </p>
            </div>
            <div className="md:col-span-2">
              <Label>Бренд по умолчанию (для входящих сообщений)</Label>
              <Select
                value={form.default_brand_id || "none"}
                onValueChange={(v) => setForm({ ...form, default_brand_id: v === "none" ? "" : v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— не выбран —</SelectItem>
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Button type="submit" variant="brand" disabled={saving}>
                {saving ? "Сохранение…" : "Сохранить подключение"}
              </Button>
            </div>
          </form>
          <div className="space-y-1.5 rounded-lg border border-border/70 bg-secondary/50 p-3 text-xs">
            <div className="font-semibold">URL вебхука для Green API:</div>
            <CopyRow value={webhookUrlGreen} />
            <div className="text-muted-foreground mt-1">
              Для бренда <strong>Сервис</strong> WhatsApp-лиды в статистике дашборда уже считаются
              из Meta (начатые диалоги). Green API понадобится позже, чтобы видеть каждого клиента в
              таблице «Лиды».
            </div>
            <div className="text-muted-foreground">
              В консоли Green API → настройки инстанса включите приём входящих (
              <code className="rounded bg-background px-1 py-0.5">incomingWebhook = yes</code>) и
              укажите этот URL как{" "}
              <code className="rounded bg-background px-1 py-0.5">webhookUrl</code>. Если заполнили
              «Токен вебхука» — впишите его в{" "}
              <code className="rounded bg-background px-1 py-0.5">webhookUrlToken</code>.
            </div>
            <a
              href="https://green-api.com/docs/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
            >
              Документация Green API <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================= CAMPAIGNS ============================= */
function CampaignsTab() {
  const list = useServerFn(listCampaignMap);
  const listUnmapped = useServerFn(listUnmappedCampaigns);
  const upsert = useServerFn(upsertCampaignMap);
  const del = useServerFn(deleteCampaignMap);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listCampaignMap>>>([]);
  const [unmapped, setUnmapped] = useState<Awaited<ReturnType<typeof listUnmappedCampaigns>>>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [f, setF] = useState({
    meta_account_id: "",
    campaign_id: "",
    campaign_name: "",
    brand_id: "",
  });

  async function load() {
    const [m, um, br] = await Promise.all([
      list(),
      listUnmapped(),
      supabase.from("brands").select("*").order("sort_order"),
    ]);
    setRows(m);
    setUnmapped(um);
    setBrands(br.data ?? []);
  }
  useEffect(() => {
    load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  async function assign(u: (typeof unmapped)[number]) {
    const brand_id = pick[u.campaign_id];
    if (!brand_id) {
      toast.error("Выберите бренд");
      return;
    }
    await upsert({
      data: {
        meta_account_id: u.meta_account_id,
        campaign_id: u.campaign_id,
        campaign_name: u.campaign_name,
        brand_id,
      },
    });
    toast.success(`«${u.campaign_name || u.campaign_id}» → бренд привязан`);
    setPick((p) => {
      const n = { ...p };
      delete n[u.campaign_id];
      return n;
    });
    load();
  }

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Непривязанные кампании</CardTitle>
          <p className="text-sm text-muted-foreground">
            Кампании из вашего Meta-кабинета, у которых есть расходы, но нет лидов (трафик/охваты).
            Привяжите к бренду, чтобы расходы попали в дашборд.
          </p>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Кампания</TableHead>
                  <TableHead>Ad account</TableHead>
                  <TableHead className="text-right">Расход, $ (60 дн.)</TableHead>
                  <TableHead>Бренд</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unmapped.map((u) => (
                  <TableRow key={u.campaign_id}>
                    <TableCell className="max-w-[320px] truncate" title={u.campaign_name}>
                      {u.campaign_name || u.campaign_id}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{u.meta_account_id}</TableCell>
                    <TableCell className="text-right font-medium">
                      ${u.spend_usd.toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={pick[u.campaign_id] ?? ""}
                        onValueChange={(v) => setPick((p) => ({ ...p, [u.campaign_id]: v }))}
                      >
                        <SelectTrigger className="w-[180px]">
                          <SelectValue placeholder="Выбрать" />
                        </SelectTrigger>
                        <SelectContent>
                          {brands.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {b.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Button size="sm" onClick={() => assign(u)}>
                        Привязать
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {unmapped.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-4">
                      Все кампании с расходами привязаны 🎉
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ручное соответствие Кампания → Бренд</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!f.brand_id) {
                toast.error("Выберите бренд");
                return;
              }
              await upsert({
                data: {
                  meta_account_id: f.meta_account_id,
                  campaign_id: f.campaign_id,
                  campaign_name: f.campaign_name,
                  brand_id: f.brand_id,
                },
              });
              toast.success("Сохранено");
              setF({ meta_account_id: "", campaign_id: "", campaign_name: "", brand_id: "" });
              load();
            }}
          >
            <div>
              <Label>Ad account (act_…)</Label>
              <Input
                required
                value={f.meta_account_id}
                onChange={(e) => setF({ ...f, meta_account_id: e.target.value })}
              />
            </div>
            <div>
              <Label>Campaign ID</Label>
              <Input
                required
                value={f.campaign_id}
                onChange={(e) => setF({ ...f, campaign_id: e.target.value })}
              />
            </div>
            <div>
              <Label>Название (опционально)</Label>
              <Input
                value={f.campaign_name}
                onChange={(e) => setF({ ...f, campaign_name: e.target.value })}
              />
            </div>
            <div>
              <Label>Бренд</Label>
              <Select value={f.brand_id} onValueChange={(v) => setF({ ...f, brand_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Выбрать" />
                </SelectTrigger>
                <SelectContent>
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit">Добавить</Button>
          </form>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ad account</TableHead>
                <TableHead>Campaign ID</TableHead>
                <TableHead>Название</TableHead>
                <TableHead>Бренд</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">{r.meta_account_id}</TableCell>
                  <TableCell className="font-mono text-xs">{r.campaign_id}</TableCell>
                  <TableCell>{r.campaign_name || "—"}</TableCell>
                  <TableCell>
                    {(r as { brands?: { name?: string } | null }).brands?.name ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={async () => {
                        await del({ data: { id: r.id } });
                        load();
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-4">
                    Соответствий пока нет
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function CopyRow({ value }: { value: string }) {
  return (
    <div className="flex items-center gap-2">
      <code className="flex-1 truncate">{value}</code>
      <Button
        size="icon"
        variant="ghost"
        onClick={() => {
          navigator.clipboard.writeText(value);
          toast.success("Скопировано");
        }}
      >
        <Copy className="h-3 w-3" />
      </Button>
    </div>
  );
}
