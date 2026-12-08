import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { metaRefreshPatch } from "./meta-lead-merge";

describe("repeated Meta sync of an existing lead", () => {
  it("keeps what staff edited: name, interest, city and brand are not overwritten", () => {
    const patch = metaRefreshPatch(
      { name: "Айдар (перезвонить)", phone: "+77011234567", interest: "Camry 75", city: "Экибастуз", brand_id: "lexus" },
      { name: "aidar", phone: "+77011234567", interest: "RAV4", city: "Павлодар", brand_id: "toyota" },
    );
    assert.equal(patch, null);
  });

  it("fills only the fields that are still empty", () => {
    const patch = metaRefreshPatch(
      { name: "Айдар", phone: null, interest: "  ", city: "Павлодар", brand_id: null },
      { name: "aidar", phone: "+77011234567", interest: "RAV4", city: "Аксу", brand_id: "toyota" },
    );
    assert.deepEqual(patch, { phone: "+77011234567", interest: "RAV4", brand_id: "toyota" });
  });

  it("writes nothing when Meta has no new data", () => {
    assert.equal(metaRefreshPatch({ name: "Айдар" }, { name: null, phone: "" }), null);
  });
});
