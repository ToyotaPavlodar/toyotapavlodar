import { after, before, describe, it } from "node:test";
import { strict as assert } from "node:assert";

// Explicit integration run: bun test --timeout 60000 src/lib/ig-bot-lead.integration.test.ts
// Requires sandbox service credentials; never logs them or touches existing accounts.
describe("Lead collected by the n8n bot", () => {
  const prefix = `crm_selftest_bot_${Date.now()}`;
  const account = `${prefix}_lexus`;
  const sender = `${prefix}_sender`;
  const phone = "+77000000031";
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? process.env["SB_SERVICE_ROLE_KEY"];
  const secret = process.env["INSTAGRAM_INTAKE_SECRET"];
  const headers: Record<string, string> = { "Content-Type": "application/json", Prefer: "return=representation" };
  if (key) {
    headers["apikey"] = key;
    if (!key.startsWith("sb_")) headers["Authorization"] = `Bearer ${key}`;
  }
  async function db(table: string, query: string, method = "GET", body?: unknown) {
    const r = await fetch(`${url}/rest/v1/${table}?${query}`, {
      method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    assert.equal(r.ok, true, `Database ${table}: ${r.status}`);
    const text = await r.text();
    return text ? (JSON.parse(text) as Array<Record<string, unknown>>) : [];
  }
  async function send(body: Record<string, unknown>, auth = `Bearer ${secret}`) {
    const r = await fetch("http://localhost:8080/api/public/instagram-bot-lead", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: auth },
      body: JSON.stringify({ ig_account_id: account, ig_user_id: sender, ...body }),
    });
    return { status: r.status, json: r.status === 200 ? ((await r.json()) as { result: string }) : null };
  }
  const leads = () => db("leads", `raw_payload->>ig_sender_id=eq.${sender}&select=id,name,phone,interest,comment`);

  before(async () => {
    assert.ok(url && key && secret, "Integration credentials must be available");
    await db("ig_autoreply", "", "POST", [
      { ig_account_id: account, ig_username: prefix, brand_id: "90f1dc35-170e-431c-9b8b-422e87cc15cd", enabled: false, dm_enabled: false },
    ]);
  });
  after(async () => {
    await db("leads", `raw_payload->>ig_sender_id=eq.${sender}`, "DELETE");
    await db("ig_autoreply", `ig_account_id=eq.${account}`, "DELETE");
  });

  it("rejects a caller without the shared secret", async () => {
    assert.equal((await send({ phone }, "Bearer wrong")).status, 401);
  });

  it("creates no lead while the bot has no phone number", async () => {
    const r = await send({ event: "lead_updated", name: "Ерлан", summary: "спросил цену" });
    assert.equal(r.json?.result, "skipped");
    assert.equal((await leads()).length, 0);
  });

  it("creates one lead with the phone, interest and the bot's summary", async () => {
    const r = await send({ event: "lead_created", name: "Ерлан", phone: "8 700 000 00 31", interest: "новый авто", model: "Lexus RX", payment: "кредит", summary: "Хочет RX в кредит" });
    assert.equal(r.json?.result, "created");
    const rows = await leads();
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.["phone"], phone);
    assert.equal(rows[0]?.["interest"], "новый авто, Lexus RX, кредит");
    assert.match(String(rows[0]?.["comment"]), /Итог бота: Хочет RX в кредит/);
  });

  it("a repeat updates the same lead and keeps what staff entered", async () => {
    const [lead] = await leads();
    await db("leads", `id=eq.${lead?.["id"]}`, "PATCH", { name: "Ерлан (перезвонить в 15:00)", interest: "Camry", comment: "заметка менеджера" });
    const r = await send({ event: "lead_updated", name: "Erlan", phone, interest: "с пробегом", summary: "Новый итог" });
    assert.equal(r.json?.result, "updated");
    const rows = await leads();
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.["name"], "Ерлан (перезвонить в 15:00)");
    assert.equal(rows[0]?.["interest"], "Camry");
    assert.match(String(rows[0]?.["comment"]), /^заметка менеджера/);
  });

  it("rejects a phone that is not a Kazakhstan mobile number", async () => {
    assert.equal((await send({ phone: "12345" })).status, 400);
  });
});
