import { after, before, describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { createHmac } from "node:crypto";

// Explicit integration run: bun test --timeout 60000 src/lib/ig-direct-intake.integration.test.ts
// Requires sandbox service credentials; never logs them or touches existing accounts.
describe("Instagram delivery integration", () => {
  const prefix = `crm_selftest_${Date.now()}`;
  const account = `${prefix}_lexus`;
  const secondAccount = `${prefix}_toyota`;
  const sender = `${prefix}_sender`;
  const phone = "+77000000021";
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? process.env["SB_SERVICE_ROLE_KEY"];
  const intakeSecret = process.env["INSTAGRAM_INTAKE_SECRET"];
  const metaSecret = process.env["META_APP_SECRET"];
  const headers: Record<string,string> = { "Content-Type":"application/json" };
  if (key) {
    headers["apikey"] = key;
    if (!key.startsWith("sb_")) headers["Authorization"] = `Bearer ${key}`;
  }
  async function db(table: string, query: string, method = "GET", body?: unknown) {
    const r = await fetch(`${url}/rest/v1/${table}?${query}`, {
      method, headers, ...(body === undefined ? {} : { body:JSON.stringify(body) }),
    });
    assert.equal(r.ok,true,`Database ${table}: ${r.status}`);
    return r.status === 204 || r.headers.get("content-length") === "0" ? [] : await r.json() as Array<Record<string,unknown>>;
  }
  async function intake(mid: string, text: string, extra: Record<string,string> = {}) {
    const r = await fetch("http://localhost:8080/api/public/instagram-intake", { method:"POST",
      headers:{ "Content-Type":"application/json",Authorization:`Bearer ${intakeSecret}` },
      body:JSON.stringify({ ig_account_id:account,sender_id:sender,message_id:`${prefix}_${mid}`,text,...extra }) });
    assert.equal(r.status,200);
  }
  before(async () => {
    assert.ok(url && key && intakeSecret && metaSecret,"Integration credentials must be available");
    await db("ig_autoreply","","POST",[
      { ig_account_id:account,ig_username:prefix,brand_id:"90f1dc35-170e-431c-9b8b-422e87cc15cd",enabled:false,dm_enabled:false },
      { ig_account_id:secondAccount,ig_username:prefix,brand_id:"1d31cd7b-22b2-40ba-b964-c6de84fec7b6",enabled:false,dm_enabled:false },
    ]);
  });
  after(async () => {
    await db("ig_direct_messages",`ig_account_id=in.(${account},${secondAccount})`,"DELETE");
    await db("crm_deals",`ig_account_id=in.(${account},${secondAccount})`,"DELETE");
    await db("leads",`raw_payload->>ig_sender_id=like.${prefix}*`,"DELETE");
    await db("ig_autoreply",`ig_account_id=in.(${account},${secondAccount})`,"DELETE");
    await db("sync_log",`message=like.*${prefix}*`,"DELETE");
  });
  it("unauthorized n8n requests cannot write", async () => {
    const r=await fetch("http://localhost:8080/api/public/instagram-intake",{ method:"POST",body:"{}" });
    assert.equal(r.status,401);
  });
  it("no phone is preserved, repeats/parallel messages produce one lead, brands stay separate", { timeout:60000 },async () => {
    await intake("question","а сколько стоит?");
    assert.equal((await db("leads",`raw_payload->>ig_sender_id=eq.${sender}`)).length,0);
    await Promise.all([
      intake("phone","Айдар 8 700 000 00 21"),
      intake("phone","Айдар 8 700 000 00 21"),
      intake("phone2","Айдар +7 700 000 00 21"),
    ]);
    let leads=await db("leads",`raw_payload->>ig_sender_id=eq.${sender}&select=id,name,phone,brand_id`);
    assert.equal(leads.length,1);
    assert.equal(leads[0]?.["name"],"Айдар");
    assert.equal(leads[0]?.["phone"],phone);
    assert.equal(leads[0]?.["brand_id"],"90f1dc35-170e-431c-9b8b-422e87cc15cd");
    let msgs=await db("ig_direct_messages",`ig_account_id=eq.${account}&select=mid,lead_id`);
    assert.equal(msgs.length,3);
    assert.ok(msgs.every(x => x["lead_id"] === leads[0]?.["id"]));
    await intake("reply","спасибо");
    msgs=await db("ig_direct_messages",`ig_account_id=eq.${account}&select=mid,lead_id`);
    assert.equal(msgs.length,4);
    assert.ok(msgs.every(x => x["lead_id"] === leads[0]?.["id"]));
    await intake("secondbrand","Айдар 8 700 000 00 21",{ ig_account_id:secondAccount });
    leads=await db("leads",`raw_payload->>ig_sender_id=eq.${sender}&select=brand_id`);
    assert.equal(leads.length,2);
    assert.deepEqual(new Set(leads.map(x=>x["brand_id"])),new Set(["90f1dc35-170e-431c-9b8b-422e87cc15cd","1d31cd7b-22b2-40ba-b964-c6de84fec7b6"]));
  });
  it("signed Meta event commits a lead; a stale delivery cannot replace the latest text", { timeout:60000 },async () => {
    const raw=JSON.stringify({ object:"instagram",entry:[{ id:account,messaging:[{
      sender:{ id:`${prefix}_meta` },timestamp:Date.now(),
      message:{ mid:`${prefix}_meta_mid`,text:"Ерлан 8 700 000 00 22" },
    }] }] });
    if (!metaSecret) throw new Error("Missing Meta test secret");
    const r=await fetch("http://localhost:8080/api/public/webhooks/instagram", { method:"POST",body:raw,
      headers:{ "Content-Type":"application/json","X-Hub-Signature-256":"sha256="+createHmac("sha256",metaSecret).update(raw).digest("hex") } });
    assert.equal(r.status,200);
    const lead=await db("leads",`raw_payload->>ig_sender_id=eq.${prefix}_meta&select=name,phone`);
    assert.equal(lead[0]?.["name"],"Ерлан");
    assert.equal(lead[0]?.["phone"],"+77000000022");
    const latestAt = new Date(Date.now()+60000).toISOString();
    const oldAt = new Date(Date.now()-86400000).toISOString();
    await intake("latest","это последнее сообщение",{ sent_at:latestAt });
    await intake("old","старое сообщение",{ sent_at:oldAt });
    const cards=await db("crm_deals",`ig_account_id=eq.${account}&ig_from_id=eq.${sender}&select=message`);
    assert.equal(cards[0]?.["message"],"это последнее сообщение");
  });
  it("different senders with the same phone in the same brand still produce one lead", { timeout:60000 },async () => {
    await Promise.all([
      intake("same_phone_a","Ерлан 87000000024",{ sender_id:`${prefix}_sender_a` }),
      intake("same_phone_b","Ерлан 87000000024",{ sender_id:`${prefix}_sender_b` }),
    ]);
    const leads=await db("leads","phone=eq.%2B77000000024&brand_id=eq.90f1dc35-170e-431c-9b8b-422e87cc15cd&select=id");
    assert.equal(leads.length,1);
    const msgs=await db("ig_direct_messages",`ig_account_id=eq.${account}&sender_id=in.(${prefix}_sender_a,${prefix}_sender_b)&select=lead_id`);
    assert.equal(msgs.length,2);
    assert.ok(msgs.every(m=>m["lead_id"]===leads[0]?.["id"]));
  });
  it("messages from the account itself never become leads or client history", async () => {
    await intake("own_message","Айдар 87000000025",{ sender_id:account });
    const msgs=await db("ig_direct_messages",`ig_account_id=eq.${account}&sender_id=eq.${account}`);
    assert.equal(msgs.length,0);
  });
  it("an unknown account is a retryable failure, not silent success",async () => {
    const r=await fetch("http://localhost:8080/api/public/instagram-intake",{ method:"POST",
      headers:{ "Content-Type":"application/json",Authorization:`Bearer ${intakeSecret}` },
      body:JSON.stringify({ ig_account_id:`${prefix}_unknown`,sender_id:sender,message_id:"unknown",text:"Айдар 87000000023" }) });
    assert.equal(r.status,503);
    assert.equal((await r.json() as { retry?: boolean }).retry,true);
  });
});