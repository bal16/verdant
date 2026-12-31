# Notification Quick-Insert — Offline Deterministic Parser Findings (Task 2)

> **Date / status:** 2026-12-26 — Task 2 Steps 2–3 implemented and scored offline. **Spike only:** no production DB, UI, plugin, or concurrency changes; no Android device runtime yet, so no device behavior is claimed or verified here.
>
> **Frozen corpus:** `v1.0`, commit `0a2acba` (`modules/verdant-notification-listener/src/corpus.ts`, `modules/verdant-notification-listener/src/types.ts`, `docs/research/notification-corpus.md`) — **80 synthetic cases: 44 positive, 36 negative** across 14 reject reasons and 4 fictional template families. Corpus and expectations were not modified; `parser.ts` does not import `corpus.ts`.

## 1. Parser-location decision: TypeScript/JS for the spike

The spike implements `parseNotification(pkg, title, text, postTime)` in `modules/verdant-notification-listener/src/parser.ts` (pure TypeScript, no ML, no network, no I/O, no `Date.now`, no logging, no persistence). Rationale:

- It can be executed and scored deterministically offline (`tsx --test`, `tsx score.ts`) without Android SDK, emulator, or device, which is required to measure accuracy against the frozen corpus during the spike.
- The same rules are auditable as text and portable to Kotlin later if the production bridge wants to keep parsing native.

**Privacy trade-off and mandatory controls (must hold before any real notification payload is handled):**

1. **Native allowlist filtering before the bridge:** on Android, filter by package/category in native code before any title or body text is crossed into JS. Only allowlisted financial packages and alerting notification types should reach the parser; everything else stays in the native listener.
2. **Raw title/text must never be persisted or logged:** the parser returns only structured draft fields (`pkg`, `postTime`, `type`, `amount`, `merchant`, `transactionDate`, `templateId`, `confidence`). No raw notification string, title, body, or extracted snippet is included in the result, debug output, or storage. Transient strings live only for the duration of one function call.
3. **Crash-reporter redaction:** crash/analytics reporters must never include raw notification payloads; redact extras, arguments, and stack-adjacent context by default and never attach `StatusBarNotification` bundles.
4. **Bounded transient memory:** process one notification at a time, drop references immediately after building the draft, cap any native-to-JS queue, and do not cache notification text.
5. **Native parsing may be required before shipping:** if redaction of raw payloads across the bridge cannot be guaranteed (including logs, dev overlays, Hermes/JS error messages, and third-party SDKs), move parsing to Kotlin inside the native listener so raw text never leaves native memory. This spike does **not** establish that the JS bridge is safe for production; it only establishes rule feasibility and accuracy.

## 2. Deterministic rule design

`parseNotification` is a pure function of its four inputs. Stages are ordered so near-miss negatives are eliminated before any positive extraction:

1. **Unsupported format:** pipe-delimited machine strings (`TRX|DEBIT|...`) and abbreviated amount units (`25rb`, `25 ribu`, `2jt`, `2 juta`, `25k`) are rejected as `unsupported_format`.
2. **Negative intent guards (ordered, exact `RejectReason` literals):**
   `otp` → `login_security` → `promo` → `failed` → `request_money` → `bill_reminder` → `pending` → `balance_reminder` → `summary_or_group`.
   Order is deliberate: `failed` precedes success detection so `berhasil dibuat, namun transaksi GAGAL` maps to `failed`; `request_money` precedes `pending` so `Permintaan uang ... menunggu persetujuan` maps to `request_money`; `bill_reminder` precedes `pending` so scheduled/autopay reminders are not treated as in-flight transfers; OTP/security/promo guards run before amount parsing so messages carrying amounts or merchant names are still rejected.
3. **Amount grammar:** currency tokens `Rp` and `IDR` (case-insensitive, optional space) followed by a numeric literal. A final 2-digit separator group is parsed as decimal fraction; 3-digit groups with a consistent separator are thousands. This normalizes `Rp25.000`, `Rp 25.000,00`, `Rp1.250.000`, `Rp500,00`, `IDR 75,000.00`, `IDR 1,250,000`, and `IDR 0.00`.
4. **Distractor isolation:** for each currency token, the clause since the last sentence boundary is classified as `fee` (`biaya admin`, `fee`, `admin fee`), `balance` (`saldo`, `available balance`, `new balance`, `total` excluding `total debit`), or `limit`. Only `primary` amounts compete. Zero or no amount → `missing_amount`; a non-zero fraction, a zero primary value, or more than one distinct primary amount (including `Rp 50.000 atau Rp 55.000` and `transfer ... Total debit Rp102.500`) → `ambiguous_amount`.
5. **Direction scoring:** weighted Indonesian/English credit and debit markers from title (weight 2) and body (weight 1), with explicit masking of `transfer masuk/dari/from` as credit and `masuk ke saldo/rekening` as a destination phrase rather than a credit verb. Neutral words (`transaksi`, `berhasil`) contribute no direction; a tie or absence → `missing_direction`.
6. **Merchant extraction:** scans title then body for `di`, `ke`, `dari`, `at`, `from`, `to`, trims at sentence punctuation, boundary verbs (`berhasil`, `diterima`, `was`, `on`, `completed`, …), currency tokens, and times, and rejects non-merchant phrases (`ke rekening Anda`, `ke saldo`, `to your account`, `at 10:15`). No match → `missing_merchant`.
7. **Output metadata:** `templateId` combines the package namespace family (used only for grouping/reporting, never for parsing decisions) with language, style, channel, direction, merchant source, and marker — e.g. `bankalpha/id-formal-transfer/debit:body-di`. `confidence` is deterministic per field in `(0,1]` (`amount` 0.96/0.98, `type` 0.93/0.97, `merchant` 0.91/0.95, `date` 1); `transactionDate = postTime`.

## 3. Measured score (actual `score.ts` output)

Command: `pnpm exec tsx modules/verdant-notification-listener/src/score.ts` (exit 0, `TOTAL FAILURES: 0`).

### Overall

| Metric | Result |
| --- | ---: |
| Cases | 80 (44 positive / 36 negative) |
| Accepted drafts | 44/44 (100.0%) |
| Positive false rejects | 0/44 (0.0%) |
| Amount exact | 44/44 (100.0%) |
| Direction/type exact | 44/44 (100.0%) |
| Merchant exact | 44/44 (100.0%) |
| Date exact (`transactionDate === postTime`) | 44/44 (100.0%) |
| All fields + date exact | 44/44 (100.0%) |
| Negative false positives | 0/36 (0.0%) |
| Reject-reason exact | 36/36 (100.0%) |
| Mean confidence (accepted positives) | amount 0.971, type 0.949, merchant 0.943, date 1.000, overall 0.966 |
| Failures / mismatches | none |

### Per-family positive breakdown

| Family | Pos | Accepted | Amount | Type | Merchant | All exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `bankalpha_id_formal` | 11 | 11 | 100.0% | 100.0% | 100.0% | 100.0% |
| `bankbeta_en_formal` | 11 | 11 | 100.0% | 100.0% | 100.0% | 100.0% |
| `ewalletdelta_qris_transfer` | 11 | 11 | 100.0% | 100.0% | 100.0% | 100.0% |
| `ewalletgamma_id_short` | 11 | 11 | 100.0% | 100.0% | 100.0% | 100.0% |

### Per-reject-reason counts

| Reason | Total | Matched | Mismatched | False positives |
| --- | ---: | ---: | ---: | ---: |
| `ambiguous_amount` | 4 | 4 | 0 | 0 |
| `balance_reminder` | 2 | 2 | 0 | 0 |
| `bill_reminder` | 2 | 2 | 0 | 0 |
| `failed` | 3 | 3 | 0 | 0 |
| `login_security` | 3 | 3 | 0 | 0 |
| `missing_amount` | 3 | 3 | 0 | 0 |
| `missing_direction` | 2 | 2 | 0 | 0 |
| `missing_merchant` | 2 | 2 | 0 | 0 |
| `otp` | 3 | 3 | 0 | 0 |
| `pending` | 2 | 2 | 0 | 0 |
| `promo` | 3 | 3 | 0 | 0 |
| `request_money` | 2 | 2 | 0 | 0 |
| `summary_or_group` | 3 | 3 | 0 | 0 |
| `unsupported_format` | 2 | 2 | 0 | 0 |

## 4. Abstentions and ambiguous-template cases

**All 36 abstentions (negative case IDs, by reason):**

- `otp` (3): `N-OTP-01`, `N-OTP-02`, `N-OTP-03`
- `login_security` (3): `N-SEC-01`, `N-SEC-02`, `N-SEC-03`
- `promo` (3): `N-PROMO-01`, `N-PROMO-02`, `N-PROMO-03`
- `failed` (3): `N-FAIL-01`, `N-FAIL-02`, `N-FAIL-03`
- `pending` (2): `N-PEND-01`, `N-PEND-02`
- `balance_reminder` (2): `N-BAL-01`, `N-BAL-02`
- `bill_reminder` (2): `N-BILL-01`, `N-BILL-02`
- `request_money` (2): `N-REQ-01`, `N-REQ-02`
- `summary_or_group` (3): `N-SUM-01`, `N-SUM-02`, `N-SUM-03`
- `missing_amount` (3): `N-NOAMT-01`, `N-NOAMT-02`, `N-NOAMT-03`
- `ambiguous_amount` (4): `N-AMBIG-01`, `N-AMBIG-02`, `N-AMBIG-03`, `N-AMBIG-04`
- `missing_direction` (2): `N-NODIR-01`, `N-NODIR-02`
- `missing_merchant` (2): `N-NOMERCH-01`, `N-NOMERCH-02`
- `unsupported_format` (2): `N-FMT-01`, `N-FMT-02`

**14 ambiguous-template positive cases** (flagged structurally by `score.ts`: title-only merchant/direction, `at <time>`, or multiple monetary mentions):

| Case | Structural tags |
| --- | --- |
| `P-A02` | multiple-monetary-mentions |
| `P-A06` | title-only-merchant, title-only-direction, neutral-body-verb |
| `P-A07` | title-only-merchant |
| `P-A08` | multiple-monetary-mentions |
| `P-B02` | multiple-monetary-mentions |
| `P-B06` | title-only-merchant, title-only-direction, time-at-marker |
| `P-B07` | title-only-merchant |
| `P-C03` | multiple-monetary-mentions |
| `P-C04` | title-only-merchant, title-only-direction |
| `P-C05` | title-only-merchant |
| `P-C11` | multiple-monetary-mentions |
| `P-D06` | title-only-merchant |
| `P-D07` | title-only-merchant |
| `P-D09` | multiple-monetary-mentions |

## 5. Failures, limitations, and scope

- **Unresolved failures on the frozen corpus:** none. All 44 positives match exactly and all 36 negatives abstain with the expected reason.
- **In-sample result, not a generalization estimate:** rules were developed and scored against the same frozen synthetic corpus (no held-out split), so 100% measures rule/corpus consistency only.
- **100% here does not imply real-bank coverage.** The corpus is a small synthetic set of four fabricated Indonesian/English template families; rules are derived from those notification styles and will need new corpora and tuning for real bank/e-wallet wording, languages, multi-currency amounts, and OEM notification formatting.
- **Broad negative guards can over-reject real messages:** terms such as `langganan`/`subscription`, `top up`, `approve`, or generic `peringatan` currently route to a reject reason even when a legitimate successful payment could contain them; the opposite trade-off is intentional for the spike (prefer abstaining over a wrong draft), but needs tightening and held-out tests before production.
- **Conservative abstention policy:** non-zero IDR decimal fractions and any conflicting secondary primary amount (such as `Total debit` differing from the transfer amount) are rejected as `ambiguous_amount` rather than guessed. Unsupported amount forms (bare numbers, abbreviated units, non-IDR currencies) also abstain rather than guess. This favors false negatives over wrong drafts, which is appropriate for a quick-insert preview that the user confirms.
- **Date policy:** `transactionDate` is set to `postTime` (epoch ms); in-message date/time strings are ignored. Timezone/DST correctness against real settlement timestamps is not evaluated by this corpus.
- **No device runtime yet:** no Android listener, bridge, permission flow, or UI was built or tested in this task. All numbers above are from offline execution of the TypeScript parser; nothing here claims on-device behavior, latency, or bridge safety.
- **Spike-only scope:** no production database schema, UI, draft lifecycle, or concurrency behavior was changed. If this feature proceeds to production, the privacy controls in §1 — especially native allowlist filtering and guaranteed raw-payload redaction, or moving parsing into Kotlin — are prerequisites.

## 6. Hardening pass: tighter negative guards + synthetic regression suite (2026-12-31)

Frozen corpus v1.0 was **not modified**; its score remains 100% (44/44 positives exact, 0/36 negative false positives, `TOTAL FAILURES: 0`).

- **Guard tightening (TS + Kotlin parser parity):** removed overly broad bare tokens that false-reject genuine success notifications while keeping genuine reminder/security/request/promo rejections:
  - `login_security`: bare `peringatan` replaced with `peringatan keamanan`.
  - `promo`: bare `selamat`, `rewards` removed (voucher/diskon/cashback/earn still reject).
  - `request_money`: bare `approve` removed; `approve to pay`, `payment request`, etc. remain.
  - `bill_reminder`: bare `tagihan`, `langganan`, `subscription` removed; reminder phrases (`pengingat tagihan`, `jatuh tempo`, `autodebit`, `autopay`, `scheduled`) remain.
  - `balance_reminder`: bare `top up`, `saldo anda` removed; low-balance/balance-alert/`saldo ... saat ini` remain.
  - Direction: added `top[- ]?up` as an expense marker so successful top-up notifications can produce an expense draft.
- **New synthetic regression suite:** `modules/verdant-notification-listener/src/parser-hardening.test.ts` (7 tests) covers successful payment with `Peringatan:` prefix, subscription payments ID/EN, bill payment containing `tagihan`, top-up expense, and continues to reject bill/balance reminders, money requests, security alerts, and promos. All 7 pass.
- **Honest limits:** this is a synthetic regression suite derived during hardening, not a real-bank held-out corpus; real sender samples, language variation, and device validation of the Kotlin parser still need a separate held-out pass before production. Device was not re-tested in this non-device pass; Kotlin compilation is verified by the Android build.

### 6.1 Kotlin parser offline parity tests (2026-12-31)

- Added `modules/verdant-notification-listener/android/src/test/java/expo/modules/verdantnotificationlistener/NotificationParserTest.kt` (generated by the committed script `modules/verdant-notification-listener/scripts/generate-kotlin-parser-test.ts` from `src/corpus.ts`) with two JUnit tests:
  - the full frozen synthetic corpus v1.0: all 44 positives (type/amount/merchant/date exact) and all 36 negatives (one per case, exact reject reason);
  - the synthetic hardening regressions (peringatan prefix, langganan/subscription, tagihan, top up, bill/balance/request rejections).
- Added `testImplementation "junit:junit:4.13.2"` to the module `build.gradle`; runs offline with `./gradlew :verdant-notification-listener:testDebugUnitTest --offline` and passes (2 tests, 0 failures).
- The JVM test caught a real Kotlin/TS parity bug: `trimMerchant` checked `merchantStop` on every growing character prefix, so a merchant starting with "Toko" was cut at prefix "To" (matching `to`) and rejected as `missing_merchant`. Fixed by applying punctuation/currency boundary scanning first and `merchantStop` once on the completed segment, matching the TS implementation.
- Not yet covered: real/redacted bank corpus and device re-verification of the Kotlin parser changes.

## 7. Held-out synthetic evaluation v2 (2026-12-31, non-device)

New synthetic corpus `modules/verdant-notification-listener/src/corpus-heldout.ts` (48 cases: 28 positive / 20 negative) was written **after** v1 tuning with deliberately different phrasings, merchants, direction verbs (`terpotong`, `keluar`, `dibayar`, `membayar`, `pembelian`, `charge ... was posted`), merchant markers (`untuk`, `kepada`), title-only direction/merchant, an unseen fictional package (`id.spike.bankzeta`), and near-miss negatives. Scorer: `score-heldout.ts` (exit 1 on any failure; prints IDs/outcomes only, no raw text).

- **Baseline (before generalization fixes):** accepted 16/28 (57.1%), all-fields exact 16/28, negative false positives 1/20 (5.0%: pending near-miss "masih dalam proses"), reject-reason exact 19/20. Failures grouped into general classes: missing merchant markers `untuk/kepada`, missing direction verbs, `incoming transfer` tie (income `incoming` vs expense `transfer`), amount classified as balance in "Saldo terpotong Rp..." clauses, trailing `selesai` captured into merchant, and pending phrase gap.
- **General fixes applied (TS + Kotlin parity):** merchant markers `kepada|untuk|for`; expense markers `dibayar|membayar|terpotong|dipotong|keluar|pembelian|charges?`; income phrase `money in`; expense `transfer` lookbehind excluding `incoming transfer`; deduction-context precedence (`terpotong|dipotong|potongan|debit` ⇒ primary amount) ahead of balance context; pending phrases `masih dalam proses|dalam proses|dalam antrian`; merchant stop word `selesai`.
- **Final held-out score:** 28/28 accepted and all-fields exact (100%), 0/20 negative false positives, 20/20 reject-reason exact (`TOTAL FAILURES: 0`). Frozen v1.0 remains 44/44 exact, 0/36 false positives. Kotlin JVM parity test now also covers all held-out cases (3 JUnit tests total, passing offline); TS regression locked in `parser-heldout.test.ts`.
- **Honest limits:** after fixes inspired by its failures, v2 is a regression suite, no longer a pristine held-out set. It is still synthetic data invented for this spike — not real bank/e-wallet notifications. Real/redacted sender samples, OEM formatting variation, and device re-verification of the updated Kotlin parser remain required before production. No device was used in this pass.

### 6.2 ShopeePay title/body amount repetition (2026-12-31)

User-provided ShopeePay screenshots show payment pushes repeating the identical amount in title and body (`Pembayaran sebesar Rp… berhasil` / `Pembayaran sebesar Rp… dengan ShopeePay telah berhasil.`). The TS parser rejected these as `ambiguous_amount` because it counted every primary occurrence; Kotlin already deduplicated by distinct value. TS now deduplicates identical `(value, fraction)` primaries before the ambiguity check (distinct values still abstain), aligning both parsers. The JVM parity test also caught a separator divergence: Kotlin joined title/body with a newline, so a title containing "Saldo" poisoned the amount-context classification for body-initial amounts (`missing_amount`); Kotlin now joins with `". "` like the TS parser. Regression tests (synthetic, generalized from the screenshots) cover the generic repeated-amount abstention (`missing_merchant`) and the incoming `Saldo ShopeePay Diterima` pattern (`Rp… telah diterima dari <sender>`) parsing as income with the sender as merchant. Frozen v1.0 and held-out v2 scores remain clean.
