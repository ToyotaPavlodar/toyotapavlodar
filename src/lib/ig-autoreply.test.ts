import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { shouldAutoReply, cleanReply } from "./ig-autoreply-rules";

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
});
