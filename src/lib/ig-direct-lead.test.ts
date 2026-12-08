import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { findKzPhone, nameNearPhone, pickLeadName, phoneVariants } from "./ig-direct-lead";

describe("lead from instagram direct", () => {
  it("«Айдар 8 701 123 45 67» gives the lead Айдар, +77011234567", () => {
    const text = "Айдар 8 701 123 45 67";
    const p = findKzPhone(text);
    assert.equal(p?.phone, "+77011234567");
    if (!p) throw new Error("Expected phone");
    assert.equal(nameNearPhone(text, p.raw), "Айдар");
  });
  it("reads every Kazakhstan phone format", () => {
    for (const t of ["+7 701 123 45 67", "8 (701) 123-45-67", "87011234567", "701 123 45 67", "77011234567", "+7(701)1234567"]) {
      assert.equal(findKzPhone(t)?.phone, "+77011234567", t);
    }
  });
  it("a message without a phone creates no lead", () => {
    assert.equal(findKzPhone("а сколько стоит?"), null);
    assert.equal(findKzPhone("цена 25 990 000 тенге"), null);
    assert.equal(findKzPhone("заказ 1234567890123456"), null);
  });
  it("takes the name from the text only when it looks like a name", () => {
    assert.equal(nameNearPhone("меня зовут ерлан, мой номер 87011234567", "87011234567"), "Ерлан");
    assert.equal(nameNearPhone("87011234567", "87011234567"), null);
    assert.equal(nameNearPhone("позвоните мне пожалуйста завтра после обеда насчет камри 87011234567", "87011234567"), null);
  });
  it("falls back to the form, the profile name, then the @username", () => {
    assert.equal(pickLeadName({ fromText: null, fromForm: "Барысбек", profileName: "B", username: "u" }), "Барысбек");
    assert.equal(pickLeadName({ fromText: null, fromForm: null, profileName: "Ерлан К.", username: "u" }), "Ерлан К.");
    assert.equal(pickLeadName({ fromText: null, fromForm: null, profileName: null, username: "erlan" }), "@erlan");
  });
  it("the same number matches whether stored as +7, 7 or 8", () => {
    assert.deepEqual(phoneVariants("+77011234567"), ["+77011234567", "77011234567", "87011234567"]);
  });
});
