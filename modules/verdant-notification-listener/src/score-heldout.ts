/**
 * Offline scoring harness for the held-out synthetic corpus (v2).
 *
 * Usage: pnpm exec tsx modules/verdant-notification-listener/src/score-heldout.ts
 * Reads corpus-heldout.ts, runs parseNotification over all cases, prints a
 * deterministic report (case IDs and outcomes only, no raw text), and exits
 * non-zero if any failure is found. Never writes to disk or makes network calls.
 */
import { heldoutCorpus } from "./corpus-heldout";
import { parseNotification } from "./parser";

const pct = (n: number, d: number): string => (d === 0 ? "n/a" : `${((100 * n) / d).toFixed(1)}%`);

function main(): number {
  const positives = heldoutCorpus.filter((c) => c.expected.kind === "draft");
  const negatives = heldoutCorpus.filter((c) => c.expected.kind === "reject");

  let accepted = 0;
  let amountExact = 0;
  let typeExact = 0;
  let merchantExact = 0;
  let allExact = 0;
  let negativeFalsePositives = 0;
  let reasonExact = 0;
  const failures: string[] = [];

  for (const c of positives) {
    const result = parseNotification(c.pkg, c.title, c.text, c.postTime);
    if (!result.ok) {
      failures.push(`${c.id} (${c.templateFamily}): rejected as ${result.reason} (expected draft)`);
      continue;
    }
    accepted += 1;
    if (c.expected.kind !== "draft") continue;
    const aOk = result.amount === c.expected.amount;
    const tOk = result.type === c.expected.type;
    const mOk = result.merchant === c.expected.merchant;
    const dOk = result.transactionDate === c.postTime;
    amountExact += Number(aOk);
    typeExact += Number(tOk);
    merchantExact += Number(mOk);
    allExact += Number(aOk && tOk && mOk && dOk);
    if (!(aOk && tOk && mOk && dOk)) {
      failures.push(
        `${c.id} (${c.templateFamily}): field mismatch amount=${result.amount}/${c.expected.amount} type=${result.type}/${c.expected.type} merchant="${result.merchant}"/"${c.expected.merchant}"`,
      );
    }
  }

  for (const c of negatives) {
    const result = parseNotification(c.pkg, c.title, c.text, c.postTime);
    if (c.expected.kind !== "reject") continue;
    if (result.ok) {
      negativeFalsePositives += 1;
      failures.push(
        `${c.id} (${c.templateFamily}): false positive draft amount=${result.amount} (expected reject ${c.expected.reason})`,
      );
      continue;
    }
    if (result.reason === c.expected.reason) {
      reasonExact += 1;
    } else {
      failures.push(
        `${c.id} (${c.templateFamily}): reject reason ${result.reason} (expected ${c.expected.reason})`,
      );
    }
  }

  console.log("Held-out synthetic corpus v2 score");
  console.log("==================================");
  console.log(
    `Cases:                        ${heldoutCorpus.length} (${positives.length} positive / ${negatives.length} negative)`,
  );
  console.log(
    `Accepted drafts:              ${accepted}/${positives.length} (${pct(accepted, positives.length)})`,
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
    `All fields + date exact:      ${allExact}/${positives.length} (${pct(allExact, positives.length)})`,
  );
  console.log(
    `Negative false positives:     ${negativeFalsePositives}/${negatives.length} (${pct(negativeFalsePositives, negatives.length)})`,
  );
  console.log(
    `Reject-reason exact:          ${reasonExact}/${negatives.length} (${pct(reasonExact, negatives.length)})`,
  );
  console.log("");
  if (failures.length > 0) {
    console.log("Failures:");
    for (const f of failures) console.log(`- ${f}`);
    console.log("");
  }
  console.log(`TOTAL FAILURES: ${failures.length}`);
  return failures.length > 0 ? 1 : 0;
}

process.exit(main());
