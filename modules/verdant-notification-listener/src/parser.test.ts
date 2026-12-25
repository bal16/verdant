import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { notificationCorpus } from "./corpus";
import { parseNotification } from "./parser";
import type { CorpusCase, ParseResult } from "./types";

const parseCase = (c: CorpusCase): ParseResult =>
  parseNotification(c.pkg, c.title, c.text, c.postTime);

const assertConfidence = (result: ParseResult): void => {
  assert.equal(result.ok, true);
  for (const [field, value] of Object.entries(result.confidence)) {
    assert.ok(value > 0 && value <= 1, `confidence.${field} out of (0,1]: ${value}`);
  }
  assert.equal(result.confidence.date, 1);
};

describe("frozen synthetic corpus (v1.0)", () => {
  const positives = notificationCorpus.filter((c) => c.expected.kind === "draft");
  const negatives = notificationCorpus.filter((c) => c.expected.kind === "reject");

  it("contains 44 positive and 36 negative cases", () => {
    assert.equal(notificationCorpus.length, 80);
    assert.equal(positives.length, 44);
    assert.equal(negatives.length, 36);
  });

  it("accepts every positive with exact type, amount, merchant, date, pkg, and bounded confidence", () => {
    for (const c of positives) {
      assert.equal(c.expected.kind, "draft");
      const result = parseCase(c);
      assert.equal(result.ok, true, `${c.id} was rejected: ${!result.ok ? result.reason : ""}`);
      if (!result.ok) continue;
      assert.equal(result.pkg, c.pkg, `${c.id} pkg passthrough`);
      assert.equal(result.postTime, c.postTime, `${c.id} postTime passthrough`);
      assert.equal(result.type, c.expected.type, `${c.id} type`);
      assert.equal(result.amount, c.expected.amount, `${c.id} amount`);
      assert.ok(Number.isInteger(result.amount) && result.amount > 0, `${c.id} whole positive IDR`);
      assert.equal(result.merchant, c.expected.merchant, `${c.id} merchant`);
      assert.equal(result.transactionDate, c.postTime, `${c.id} transactionDate`);
      assert.ok(result.templateId.length > 0, `${c.id} templateId`);
      assertConfidence(result);
    }
  });

  it("rejects every negative with the exact expected reason and no false positives", () => {
    for (const c of negatives) {
      assert.equal(c.expected.kind, "reject");
      const result = parseCase(c);
      assert.equal(result.ok, false, `${c.id} should not produce a draft`);
      if (result.ok) continue;
      assert.equal(result.reason, c.expected.reason, `${c.id} reason`);
    }
  });
});

describe("focused deterministic rules", () => {
  const byId = (id: string): CorpusCase => {
    const found = notificationCorpus.find((c) => c.id === id);
    assert.ok(found, `missing corpus case ${id}`);
    return found;
  };

  it("ignores admin-fee, zero-fee, balance, and total distractors", () => {
    for (const id of ["P-A02", "P-A08", "P-C03", "P-C11", "P-D04", "P-D09", "P-B08", "P-C05"]) {
      assert.equal(parseCase(byId(id)).ok, true, id);
    }
    const feeAndBalance = parseCase(byId("P-A02"));
    assert.equal(feeAndBalance.ok, true);
    if (feeAndBalance.ok) assert.equal(feeAndBalance.amount, 1_250_000);

    const zeroFee = parseCase(byId("P-B08"));
    assert.equal(zeroFee.ok, true);
    if (zeroFee.ok) assert.equal(zeroFee.amount, 260_000);
  });

  it("rejects non-zero decimal fractions as ambiguous_amount", () => {
    for (const id of ["N-AMBIG-01", "N-AMBIG-03"]) {
      const result = parseCase(byId(id));
      assert.deepEqual(result, { ok: false, reason: "ambiguous_amount" }, id);
    }
  });

  it("rejects conflicting or alternative amounts as ambiguous_amount", () => {
    for (const id of ["N-AMBIG-02", "N-AMBIG-04"]) {
      const result = parseCase(byId(id));
      assert.deepEqual(result, { ok: false, reason: "ambiguous_amount" }, id);
    }
  });

  it("extracts merchant from title when the body has none or only a time", () => {
    for (const id of ["P-A06", "P-A07", "P-B06", "P-B07", "P-C04", "P-C05", "P-D06", "P-D07"]) {
      const result = parseCase(byId(id));
      assert.equal(result.ok, true, id);
    }
    const timeAt = parseCase(byId("P-B06"));
    assert.equal(timeAt.ok, true);
    if (timeAt.ok) assert.equal(timeAt.merchant, "Klinik Gigi Bintang");
  });

  it("combines title direction with a neutral success body", () => {
    const result = parseCase(byId("P-A06"));
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.type, "expense");
      assert.equal(result.amount, 48_000);
      assert.equal(result.merchant, "Warung Tiga Daun");
    }
  });

  it("rejects neutral 'Transaksi ... berhasil' notifications as missing_direction", () => {
    for (const id of ["N-NODIR-01", "N-NODIR-02"]) {
      assert.deepEqual(parseCase(byId(id)), { ok: false, reason: "missing_direction" }, id);
    }
  });

  it("rejects missing counterparty even when 'at' is followed by a clock time", () => {
    for (const id of ["N-NOMERCH-01", "N-NOMERCH-02"]) {
      assert.deepEqual(parseCase(byId(id)), { ok: false, reason: "missing_merchant" }, id);
    }
  });

  it("rejects compact abbreviated amounts and pipe-delimited payloads as unsupported_format", () => {
    for (const id of ["N-FMT-01", "N-FMT-02"]) {
      assert.deepEqual(parseCase(byId(id)), { ok: false, reason: "unsupported_format" }, id);
    }
  });

  it("applies terminal-state guards before transaction parsing", () => {
    assert.deepEqual(parseCase(byId("N-OTP-02")), { ok: false, reason: "otp" });
    assert.deepEqual(parseCase(byId("N-FAIL-02")), { ok: false, reason: "failed" });
    assert.deepEqual(parseCase(byId("N-REQ-01")), { ok: false, reason: "request_money" });
    assert.deepEqual(parseCase(byId("N-BILL-01")), { ok: false, reason: "bill_reminder" });
    assert.deepEqual(parseCase(byId("N-SUM-02")), { ok: false, reason: "summary_or_group" });
  });

  it("normalizes Indonesian and English IDR amount formats", () => {
    const expectedAmounts: Record<string, number> = {
      "P-A01": 25_000,
      "P-A02": 1_250_000,
      "P-A04": 25_000,
      "P-B01": 75_000,
      "P-B02": 1_250_000,
      "P-B03": 4_000_000,
      "P-C06": 9_500,
    };
    for (const [id, amount] of Object.entries(expectedAmounts)) {
      const result = parseCase(byId(id));
      assert.equal(result.ok, true, id);
      if (result.ok) assert.equal(result.amount, amount, id);
    }
  });
});
