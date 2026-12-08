import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { canonicalKzPhone, looksLikeBot, maskKzPhone, parseIgNick, parseZayavkaBrand, zayavkaSchema } from "./zayavka";

describe("Request form from Direct", () => {
  it("accepts only the three brands", () => {
    assert.equal(parseZayavkaBrand("toyota"), "toyota");
    assert.equal(parseZayavkaBrand("LEXUS"), "lexus");
    assert.equal(parseZayavkaBrand("asp"), "asp");
    assert.equal(parseZayavkaBrand("service"), null);
    assert.equal(parseZayavkaBrand(undefined), null);
  });

  it("masks the phone as +7 (7XX) XXX-XX-XX and stores +7XXXXXXXXXX", () => {
    assert.equal(maskKzPhone("+7 (747) 284-25-95"), "+7 (747) 284-25-95");
    assert.equal(maskKzPhone("87472842595"), "+7 (747) 284-25-95");
    assert.equal(maskKzPhone("+7 (74"), "+7 (74");
    assert.equal(maskKzPhone("+7 ("), "+7");
    assert.equal(canonicalKzPhone("87472842595"), "+77472842595");
    assert.equal(canonicalKzPhone("+7 (747) 284-25-9"), null);
    assert.equal(canonicalKzPhone("+7 (347) 284-25-95"), null);
  });

  it("keeps a valid Instagram nick and drops anything else", () => {
    assert.equal(parseIgNick("@zapoinov"), "zapoinov");
    assert.equal(parseIgNick("a.b_1"), "a.b_1");
    assert.equal(parseIgNick("<script>"), null);
    assert.equal(parseIgNick(""), null);
  });

  it("requires name and full phone, interest is optional", () => {
    const ok = { brand: "toyota", name: "Юрий", phone: "+7 (747) 284-25-95", elapsedMs: 5000 };
    assert.equal(zayavkaSchema.safeParse(ok).success, true);
    assert.equal(zayavkaSchema.safeParse({ ...ok, name: " " }).success, false);
    assert.equal(zayavkaSchema.safeParse({ ...ok, phone: "+7 (747)" }).success, false);
    assert.equal(zayavkaSchema.safeParse({ ...ok, brand: "service" }).success, false);
  });

  it("treats a filled hidden field or an instant submit as a bot", () => {
    assert.equal(looksLikeBot({ website: "http://x", elapsedMs: 9000 }), true);
    assert.equal(looksLikeBot({ website: "", elapsedMs: 300 }), true);
    assert.equal(looksLikeBot({ website: null, elapsedMs: 5000 }), false);
  });
});
