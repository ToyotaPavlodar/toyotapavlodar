import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { shouldAutoReply, cleanReply, dmText, IG_DM_MAX } from "./ig-autoreply-rules";

describe("ig autoreply rules", () => {
  it("skips the account's own comments", () => {
    assert.equal(shouldAutoReply({ igAccountId: "1", fromId: "1", text: "hi", enabled: true }), false);
  });
  it("replies to other people when enabled", () => {
    assert.equal(shouldAutoReply({ igAccountId: "1", fromId: "2", text: "цена?", enabled: true }), true);
  });
  it("does nothing when autoreply is off", () => {
    assert.equal(shouldAutoReply({ igAccountId: "1", fromId: "2", text: "цена?", enabled: false }), false);
  });
  it("strips quotes from replies", () => {
    assert.equal(cleanReply('«Привет» "мир"'), "Привет мир");
  });
  it("uses the ready-made direct text from settings instead of the AI text", () => {
    assert.equal(dmText(" Здравствуйте! Напишите ваш номер ", "текст ИИ"), "Здравствуйте! Напишите ваш номер");
    assert.equal(dmText("", "текст ИИ"), "текст ИИ");
  });
  it("keeps a direct message within Instagram's 1000 characters", () => {
    assert.equal(dmText(null, "а".repeat(1500)).length, IG_DM_MAX);
  });
});
