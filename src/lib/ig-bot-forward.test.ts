import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { botForwardPayload, botLeadInterest, managerReplyPayload } from "./ig-bot-forward";

const ACCOUNT = "17841459379415413";

describe("Direct events forwarded to the n8n bot", () => {
  it("forwards a client's message with Meta's own message id", () => {
    const p = botForwardPayload(ACCOUNT, {
      sender: { id: "client1" }, recipient: { id: ACCOUNT }, timestamp: 1796714329027,
      message: { mid: "m_1", text: "Айдар 8 701 123 45 67" },
    });
    assert.deepEqual(p, {
      ig_account_id: ACCOUNT, sender_id: "client1", recipient_id: ACCOUNT, sender_username: "",
      text: "Айдар 8 701 123 45 67", mid: "m_1", timestamp: 1796714329027, is_echo: false, attachments: null,
    });
  });

  it("forwards the salon's own message as an echo so the bot goes quiet", () => {
    const p = botForwardPayload(ACCOUNT, {
      sender: { id: ACCOUNT }, recipient: { id: "client1" }, timestamp: 5,
      message: { mid: "m_2", text: "Здравствуйте, это менеджер", is_echo: true },
    });
    assert.equal(p?.is_echo, true);
    assert.equal(p?.recipient_id, "client1");
  });

  it("tells the bot about a manager's reply sent from the CRM as an echo with Meta's message id", () => {
    assert.deepEqual(managerReplyPayload(ACCOUNT, "client1", "m_out_1", "Здравствуйте, это менеджер", 7), {
      ig_account_id: ACCOUNT, sender_id: ACCOUNT, recipient_id: "client1", sender_username: "",
      text: "Здравствуйте, это менеджер", mid: "m_out_1", timestamp: 7, is_echo: true, attachments: null,
    });
  });

  it("sends an empty text and the attachments for a message without text", () => {
    const p = botForwardPayload(ACCOUNT, {
      sender: { id: "client1" }, recipient: { id: ACCOUNT }, timestamp: 5,
      message: { mid: "m_3", attachments: [{ type: "image" }] },
    });
    assert.equal(p?.text, "");
    assert.deepEqual(p?.attachments, [{ type: "image" }]);
  });

  it("does not forward read and delivery receipts", () => {
    assert.equal(botForwardPayload(ACCOUNT, { sender: { id: "client1" }, recipient: { id: ACCOUNT }, timestamp: 5 }), null);
    assert.equal(botForwardPayload(ACCOUNT, { sender: { id: "client1" }, recipient: { id: ACCOUNT }, message: { text: "x" } }), null);
  });
});

describe("interest of a lead collected by the bot", () => {
  it("joins interest, model and payment into one line", () => {
    assert.equal(botLeadInterest({ interest: "новый авто", model: "Lexus RX", payment: "кредит" }), "новый авто, Lexus RX, кредит");
  });
  it("is empty when the bot learned nothing", () => {
    assert.equal(botLeadInterest({ interest: " ", model: null }), null);
  });
});
