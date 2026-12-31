/**
 * Offline scoring harness for the frozen notification corpus.
 *
 * Usage: pnpm exec tsx modules/verdant-notification-listener/src/score.ts
 * Reads corpus.ts, runs parseNotification over all cases, prints a deterministic
 * report, and never writes raw notification text to disk or makes network calls.
 */
import { notificationCorpus } from "./corpus";
import { parseNotification } from "./parser";
import type { CorpusCase, RejectReason } from "./types";

type FamilyStats = {
  total: number;
  accepted: number;
  amountExact: number;
  typeExact: number;
  merchantExact: number;
  allExact: number;
};

type ReasonStats = {
  total: number;
  matched: number;
  falsePositives: number;
  wrongReason: number;
};

const pct = (n: number, d: number): string => (d === 0 ? "n/a" : `${((100 * n) / d).toFixed(1)}%`);

const isPositiveDraft = (c: CorpusCase): boolean => c.expected.kind === "draft";

function structuralTags(c: CorpusCase): string[] {
  const tags: string[] = [];
  const bodyHasDirection =
    /\b(?:pembayaran|bayar|terbayar|payment|paid|debit(?:ed)?|kirim|qris|purchase(?:d)?|dana masuk|transfer masuk|masuk|diterima|terima|refund|deposit|credit(?:ed)?|received?|kredit|transfer(?:\s+(?:dari|from))?)\b/i.test(
      c.text,
    );
  if (/\b(?:di|ke|dari|at|from|to)\s+/.test(c.title)) {
    tags.push("title-only-merchant");
  }
  if (!bodyHasDirection) {
    tags.push("title-only-direction");
  }
  if (/\bat\s+\d{1,2}:\d{2}\b/i.test(c.text)) {
    tags.push("time-at-marker");
  }
  const currencyTokens = c.text.match(/\b(?:Rp|IDR)\s*[0-9][0-9.,]*/gi) ?? [];
  if (currencyTokens.length >= 3) {
    tags.push("multiple-monetary-mentions");
  }
  if (/\btransaksi\b/i.test(c.text) && !bodyHasDirection) {
    tags.push("neutral-body-verb");
  }
  return tags;
}

function printReport(): number {
  const positives = notificationCorpus.filter(isPositiveDraft);
  const negatives = notificationCorpus.filter((c) => !isPositiveDraft(c));

  let amountExact = 0;
  let typeExact = 0;
  let merchantExact = 0;
  let dateExact = 0;
  let allExact = 0;
  let falseRejects = 0;
  let negativeFalsePositives = 0;
  let reasonExact = 0;

  const totalConfidence = { amount: 0, type: 0, merchant: 0, date: 0 };
  let acceptedCount = 0;

  const familyStats = new Map<string, FamilyStats>();
  const reasonStats = new Map<RejectReason, ReasonStats>();
  const positiveFailures: string[] = [];
  const negativeFailures: string[] = [];
  const abstentions: string[] = [];
  const ambiguousTemplates: string[] = [];

  for (const c of notificationCorpus) {
    const result = parseNotification(c.pkg, c.title, c.text, c.postTime);
    if (c.expected.kind === "draft") {
      const fam = familyStats.get(c.templateFamily) ?? {
        total: 0,
        accepted: 0,
        amountExact: 0,
        typeExact: 0,
        merchantExact: 0,
        allExact: 0,
      };
      fam.total += 1;
      if (!result.ok) {
        falseRejects += 1;
        positiveFailures.push(`${c.id} (${c.templateFamily}): rejected as ${result.reason}`);
        familyStats.set(c.templateFamily, fam);
        continue;
      }
      fam.accepted += 1;
      acceptedCount += 1;
      totalConfidence.amount += result.confidence.amount;
      totalConfidence.type += result.confidence.type;
      totalConfidence.merchant += result.confidence.merchant;
      totalConfidence.date += result.confidence.date;

      const aOk = result.amount === c.expected.amount;
      const tOk = result.type === c.expected.type;
      const mOk = result.merchant === c.expected.merchant;
      const dOk = result.transactionDate === c.postTime;
      amountExact += Number(aOk);
      typeExact += Number(tOk);
      merchantExact += Number(mOk);
      dateExact += Number(dOk);
      const allOk = aOk && tOk && mOk && dOk;
      allExact += Number(allOk);
      fam.amountExact += Number(aOk);
      fam.typeExact += Number(tOk);
      fam.merchantExact += Number(mOk);
      fam.allExact += Number(allOk);
      familyStats.set(c.templateFamily, fam);

      if (!allOk) {
        positiveFailures.push(
          `${c.id} (${c.templateFamily}): type=${result.type}/${c.expected.type} ` +
            `amount=${result.amount}/${c.expected.amount} merchant=${result.merchant}/${c.expected.merchant} ` +
            `date=${result.transactionDate}/${c.postTime}`,
        );
      }
      const tags = structuralTags(c);
      if (tags.length > 0) {
        ambiguousTemplates.push(`${c.id} (${c.templateFamily}): ${tags.join(", ")}`);
      }
    } else {
      const expectedReason = c.expected.reason;
      const stats = reasonStats.get(expectedReason) ?? {
        total: 0,
        matched: 0,
        falsePositives: 0,
        wrongReason: 0,
      };
      stats.total += 1;
      if (result.ok) {
        negativeFalsePositives += 1;
        stats.falsePositives += 1;
        negativeFailures.push(
          `${c.id} (${c.templateFamily}): false positive -> ${result.type} ${result.amount} ${result.merchant}`,
        );
      } else if (result.reason === expectedReason) {
        reasonExact += 1;
        stats.matched += 1;
      } else {
        stats.wrongReason += 1;
        negativeFailures.push(
          `${c.id} (${c.templateFamily}): reason ${result.reason} != ${expectedReason}`,
        );
      }
      reasonStats.set(expectedReason, stats);
      abstentions.push(`${c.id}: ${expectedReason}`);
    }
  }

  const mean = (n: number): string =>
    acceptedCount === 0 ? "n/a" : (n / acceptedCount).toFixed(3);
  const overallMean = (
    (totalConfidence.amount +
      totalConfidence.type +
      totalConfidence.merchant +
      totalConfidence.date) /
    (acceptedCount * 4)
  ).toFixed(3);

  console.log("Notification parser scoring report (frozen synthetic corpus v1.0)");
  console.log("=".repeat(72));
  console.log(
    `Cases: ${notificationCorpus.length} total | ${positives.length} positive | ${negatives.length} negative`,
  );
  console.log("");

  console.log("Positives (accuracy over all positive cases; false rejects count as errors)");
  console.log("-".repeat(72));
  console.log(
    `Accepted drafts:              ${acceptedCount}/${positives.length} (${pct(acceptedCount, positives.length)})`,
  );
  console.log(
    `Positive false rejects:       ${falseRejects}/${positives.length} (${pct(falseRejects, positives.length)})`,
  );
  console.log(
    `Amount exact:                 ${amountExact}/${positives.length} (${pct(amountExact, positives.length)})`,
  );
  console.log(
    `Direction/type exact:         ${typeExact}/${positives.length} (${pct(typeExact, positives.length)})`,
  );
  console.log(
    `Merchant exact:               ${merchantExact}/${positives.length} (${pct(merchantExact, positives.length)})`,
  );
  console.log(
    `Date exact (== postTime):     ${dateExact}/${positives.length} (${pct(dateExact, positives.length)})`,
  );
  console.log(
    `All fields + date exact:      ${allExact}/${positives.length} (${pct(allExact, positives.length)})`,
  );
  console.log("");

  console.log("Negatives");
  console.log("-".repeat(72));
  console.log(
    `Negative false positives:     ${negativeFalsePositives}/${negatives.length} (${pct(negativeFalsePositives, negatives.length)})`,
  );
  console.log(
    `Reject-reason exact:          ${reasonExact}/${negatives.length} (${pct(reasonExact, negatives.length)})`,
  );
  console.log("");

  console.log("Per-family positive breakdown");
  console.log("-".repeat(72));
  console.log("family                          pos  accepted  amount  type  merchant  all");
  for (const [family, s] of [...familyStats.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    console.log(
      `${family.padEnd(31)} ${String(s.total).padStart(3)}  ${String(s.accepted).padStart(8)}  ` +
        `${pct(s.amountExact, s.total).padStart(6)}  ${pct(s.typeExact, s.total).padStart(4)}  ` +
        `${pct(s.merchantExact, s.total).padStart(8)}  ${pct(s.allExact, s.total).padStart(5)}`,
    );
  }
  console.log("");

  console.log("Per-reject-reason counts");
  console.log("-".repeat(72));
  console.log("reason                          total  matched  mismatched  false-positive");
  for (const [reason, s] of [...reasonStats.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    console.log(
      `${reason.padEnd(31)} ${String(s.total).padStart(5)}  ${String(s.matched).padStart(7)}  ` +
        `${String(s.wrongReason).padStart(10)}  ${String(s.falsePositives).padStart(15)}`,
    );
  }
  console.log("");

  console.log("Mean confidence (accepted positives only)");
  console.log("-".repeat(72));
  console.log(
    `amount=${mean(totalConfidence.amount)} type=${mean(totalConfidence.type)} ` +
      `merchant=${mean(totalConfidence.merchant)} date=${mean(totalConfidence.date)} overall=${overallMean}`,
  );
  console.log("");

  console.log("Positive failures / mismatches");
  console.log("-".repeat(72));
  console.log(positiveFailures.length === 0 ? "none" : positiveFailures.join("\n"));
  console.log("");

  console.log("Negative false positives / reason mismatches");
  console.log("-".repeat(72));
  console.log(negativeFailures.length === 0 ? "none" : negativeFailures.join("\n"));
  console.log("");

  console.log(`Abstentions (all ${abstentions.length} negative case IDs)`);
  console.log("-".repeat(72));
  console.log(abstentions.join("\n"));
  console.log("");

  console.log(`Ambiguous-template positive cases (${ambiguousTemplates.length})`);
  console.log("-".repeat(72));
  console.log(ambiguousTemplates.length === 0 ? "none" : ambiguousTemplates.join("\n"));
  console.log("");

  const totalFailures = positiveFailures.length + negativeFailures.length;
  console.log(`TOTAL FAILURES: ${totalFailures}`);
  return totalFailures;
}

const failures = printReport();
process.exitCode = failures === 0 ? 0 : 1;
