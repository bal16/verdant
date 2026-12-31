import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { heldoutCorpus } from "./corpus-heldout";
import { parseNotification } from "./parser";

/**
 * Regression checks for the held-out synthetic corpus v2. The baseline score
 * before generalization fixes (16/28 accepted, 1 false positive) is recorded
 * in docs/research/notification-parser-findings.md §7; after the general fixes
 * this suite locks in the improved behavior. Synthetic data only.
 */
describe("held-out synthetic corpus v2", () => {
  it("contains the expected case counts", () => {
    const positives = heldoutCorpus.filter((c) => c.expected.kind === "draft");
    const negatives = heldoutCorpus.filter((c) => c.expected.kind === "reject");
    assert.equal(heldoutCorpus.length, 48);
    assert.equal(positives.length, 28);
    assert.equal(negatives.length, 20);
  });

  it("parses every held-out positive exactly", () => {
    for (const c of heldoutCorpus) {
      if (c.expected.kind !== "draft") continue;
      const result = parseNotification(c.pkg, c.title, c.text, c.postTime);
      assert.equal(result.ok, true, `${c.id}: expected draft, got ${JSON.stringify(result)}`);
      if (!result.ok) continue;
      assert.equal(result.type, c.expected.type, c.id);
      assert.equal(result.amount, c.expected.amount, c.id);
      assert.equal(result.merchant, c.expected.merchant, c.id);
      assert.equal(result.transactionDate, c.postTime, c.id);
    }
  });

  it("rejects every held-out negative with the expected reason", () => {
    for (const c of heldoutCorpus) {
      if (c.expected.kind !== "reject") continue;
      const result = parseNotification(c.pkg, c.title, c.text, c.postTime);
      assert.equal(result.ok, false, `${c.id}: expected reject ${c.expected.reason}`);
      if (result.ok) continue;
      assert.equal(result.reason, c.expected.reason, c.id);
    }
  });
});
