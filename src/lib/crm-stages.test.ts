import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { CRM_STAGES, initialStageForSource, isClosedStage } from "./crm-stages";

describe("crm stages", () => {
  it("comments are the first column, direct the second", () => {
    assert.equal(CRM_STAGES[0]?.id, "ig_comment");
    assert.equal(CRM_STAGES[1]?.id, "ig_direct");
  });
  it("instagram comment lands in comments column", () => {
    assert.equal(initialStageForSource("ig_comment"), "ig_comment");
  });
  it("instagram direct lands in direct column", () => {
    assert.equal(initialStageForSource("ig_direct"), "ig_direct");
  });
  it("won and lost are closed", () => {
    assert.equal(isClosedStage("deal_won"), true);
    assert.equal(isClosedStage("meeting"), false);
  });
});
