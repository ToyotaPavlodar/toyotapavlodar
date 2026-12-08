import { it } from "node:test";
import { strict as assert } from "node:assert";
import { BUSINESS_TZ } from "./month-range";

it("shows Pavlodar time (UTC+5) whatever the viewer's own time zone", () => {
  const shown = new Date("2026-12-08T09:29:00Z").toLocaleString("ru-RU", {
    timeZone: BUSINESS_TZ, hour: "2-digit", minute: "2-digit",
  });
  assert.equal(shown, "14:29");
});
