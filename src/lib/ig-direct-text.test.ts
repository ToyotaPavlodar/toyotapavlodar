import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { directMessageText, isDirectPlaceholder, parseDirectForm } from "./ig-direct-text";

describe("instagram direct text", () => {
  it("reads name, phone and city from an Instagram form message", () => {
    const f = parseDirectForm(
      "Здравствуйте! Я заполнил(-а) форму и хочу узнать больше о вашей компании.\nFull name: Барысбек\nPhone number: 8 (701) 423 0408\nCity: Астана",
    );
    assert.deepEqual(f, { name: "Барысбек", phone: "8 (701) 423 0408", city: "Астана" });
  });
  it("finds nothing in an ordinary message", () => {
    assert.deepEqual(parseDirectForm("Сколько стоит Camry?"), { name: null, phone: null, city: null });
  });
  it("a label for a textless message never counts as the client's text", () => {
    assert.equal(isDirectPlaceholder(directMessageText("", [{ type: "template" }])), true);
    assert.equal(isDirectPlaceholder("Нажал(а) кнопку «Написать» (без текста)"), true);
    assert.equal(isDirectPlaceholder("Сколько стоит Camry?"), false);
  });
});
