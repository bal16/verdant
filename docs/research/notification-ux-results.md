# Notification Quick-Insert — UX Timing & Usability Results (Task 4)

> **Date / status:** 2026-12-31 — Task 4 partial evidence (automated/desk, synthetic only). **Not a production feature verdict.**
>
> **Scope:** standalone spike only (`dev.blly.verdant.notifspike` v0.1-spike + synthetic sender `id.spike.bankalpha` v0.1-spike), on a real Android device. No Verdant/Expo integration, no real bank/e-wallet app, no real user notifications, no real account data.
>
> **Hard constraints observed:** no `adb reboot`, no airplane mode, no tethering changes, no network-disrupting commands, no uninstall/modify of `dev.blly.verdant`. All adb commands used `-s 27191JEGR12158`. No secrets printed/read.

## 1. Environment

| Item | Value |
|---|---|
| Device | Pixel 6a (`bluejay`), Android 17 / API 37, serial `27191JEGR12158` |
| Spike app | `dev.blly.verdant.notifspike` v0.1-spike (debug), installed |
| Synthetic sender | `id.spike.bankalpha` v0.1-spike (debug), installed |
| Listener | `dev.blly.verdant.notifspike/.SpikeNotificationListenerService` enabled in secure settings (confirmed) |
| POST_NOTIFICATIONS | granted to spike + sender via `adb shell pm grant` |
| Worktree | `/home/bal/.local/share/opencode/worktree/e9fde8/notification-quick-insert` (`spike/notification-quick-insert`) |
| Spike source (not in repo) | `/tmp/opencode/notif-spike/` (rebuilt locally with cached Gradle 8.11.1 / JDK 17) |

## 2. Method (what was actually measured)

### 2.1 Detected path (automated, explicit-intent delivery)

For 10 synthetic cases (3 template variants cycled: debit QRIS 25,000 Kopi Sintetis, credit transfer 150,000 SINTETIS A, debit QRIS 45,000 Warung Sintetis; mixed type/amount/merchant):

1. Clean spike drafts (`run-as` rm prefs) and start MainActivity.
2. Clear logcat.
3. Record `t0` = device `date +%s%3N`.
4. Trigger synthetic sender: `adb shell am start -n id.spike.bankalpha/.SendActivity --es mode <mode>`.
5. Wait for logcat `draft_created` and `own_notification action=post` (VerdantNotifSpike tag, epoch logcat timestamps).
6. Deliver content intent equivalent to PendingIntent: `adb shell am start -n dev.blly.verdant.notifspike/.MainActivity --es draftId <id> -f 0x24000000` (explicit intent, not real shade tap).
7. Wait for logcat `prefill_opened`.
8. Send consume action: `adb shell am start -n dev.blly.verdant.notifspike/.MainActivity -a dev.blly.verdant.notifspike.action.CONSUME --es draftId <id> -f 0x24000000`.
9. Wait for logcat `draft_consumed_simulated_save`.

Timestamps are device epoch milliseconds from logcat (`-v epoch`) for app events, and device `date +%s%3N` for command triggers. Same clock source (device).

**What this path does NOT measure:** real notification shade open/find/tap latency, human reading/verification time, field correction time, category selection (required in real Verdant), wallet selection, real Verdant AddTransaction form rendering/validation, App Lock unlock, or real save to Verdant DB.

### 2.2 Manual-entry baseline (automated, simplified spike screen)

The standalone spike has no Verdant-like transaction form. A minimal `ManualEntryActivity` was added in `/tmp/opencode/notif-spike` (not committed) with: amount numeric input, merchant text input, wallet fixed to "Cash (default, synthetic)", category noted as "not selected - real Verdant would require category", and a "Save (simulated)" button. It logs `manual_entry_opened` and `manual_entry_saved`.

For 10 runs (same amount/merchant values as detected cases):

1. Clear logcat.
2. Record `t0` = device `date +%s%3N`.
3. `am start -n dev.blly.verdant.notifspike/.ManualEntryActivity`.
4. Wait for `manual_entry_opened`.
5. `adb shell input text <amount>` + TAB + `input text <merchant>` + TAB + ENTER (minimal automation delays: 0.15s after open, 0.1s between inputs, 0.05s before Enter; total ~0.5s scripted sleep, plus adb/input latency).
6. Wait for `manual_entry_saved`.

**What this baseline does NOT measure:** real Verdant manual entry. Real Verdant form requires category selection (mandatory), uses custom numpad/touch target flow, may require wallet selection/change, date selection, note, currency/display handling, and DB save via `transaction.service`. Human typing/reading/hesitation is not simulated. The 0.5s scripted sleeps and adb input latency are automation artifacts, not human timing.

### 2.3 Real shade tap attempt (one case, exploratory)

One exploratory real shade-tap attempt was performed (credit transfer case): synthetic notification posted, shade expanded via `cmd statusbar expand-notifications`, `uiautomator dump` used to locate `text="Transaction detected"` bounds, `input tap` sent to center of that bounds. The notification content intent did not produce `prefill_opened`; instead MainActivity resumed and cleaned the draft as orphan (`orphan_draft_cleaned`) because the own notification was no longer active and the intent carried no draftId. This indicates the tap did not deliver the content PendingIntent in that attempt (coordinate/target miss or shade interaction issue). The attempt is recorded as evidence of real-shade fragility, not as a successful timing sample.

## 3. Results — detected path (explicit intent, automated)

Raw JSONL: `/tmp/opencode/notif_spike_timing2.jsonl` (local). All 10 runs completed; `existed=true` for every consume.

| Case | Type | Amount | Draft created (ms from t0) | Prefill opened (ms from t0) | Saved (ms from t0) | Open cmd→prefill (ms) | Prefill→save (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| debit_kopi_25k | expense | 25000 | 508 | 873 | 1029 | 57 | 156 |
| credit_sintetis_150k | income | 150000 | 375 | 644 | 829 | 60 | 185 |
| debit_warung_45k | expense | 45000 | 367 | 612 | 791 | 61 | 179 |
| debit_kopi_25k_r2 | expense | 25000 | 338 | 589 | 782 | 58 | 193 |
| credit_sintetis_150k_r2 | income | 150000 | 353 | 600 | 787 | 70 | 187 |
| debit_warung_45k_r2 | expense | 45000 | 394 | 580 | 749 | 47 | 169 |
| debit_kopi_25k_r3 | expense | 25000 | 359 | 573 | 756 | 63 | 183 |
| credit_sintetis_150k_r3 | income | 150000 | 374 | 634 | 801 | 78 | 167 |
| debit_warung_45k_r3 | expense | 45000 | 363 | 580 | 763 | 67 | 183 |
| debit_kopi_25k_r4 | expense | 25000 | 336 | 569 | 755 | 65 | 186 |

**Medians / ranges (n=10):**

| Metric | Median | Min | Max |
|---|---:|---:|---:|
| Trigger → draft created + own notification posted | 365 ms | 336 ms | 508 ms |
| Trigger → prefill opened (explicit intent) | 595 ms | 569 ms | 873 ms |
| Trigger → saved (explicit consume) | 785 ms | 749 ms | 1029 ms |
| Open command → prefill opened | 62 ms | 47 ms | 78 ms |
| Prefill opened → saved (scripted immediate consume) | 183 ms | 156 ms | 193 ms |

**Interpretation (with caveats):** the spike's system path (sender post → listener parse/store → own notification → explicit intent open → prefill render) completed in <1s in this automated setup. The 183ms "prefill→save" is meaningless as human verification time because consume was scripted immediately with no review, no field edits, no category/wallet selection, and no Verdant save transaction. Real user time would be dominated by shade interaction, reading, verification, and missing-field completion.

## 4. Results — manual baseline (simplified spike screen, automated)

Raw JSONL: `/tmp/opencode/notif_spike_manual3.jsonl` (local). All 10 runs completed; `manual_entry_saved` logged for every run.

**Automation artifact (important):** in all 10 runs the first digit of the amount was dropped by the adb input sequence (e.g. intended 25000 saved as 5000, intended 150000 saved as 50000). Merchant text was saved correctly. This indicates a focus/race issue in the automated input (field focus not ready when first char was sent). The timing still captures the end-to-end scripted flow (launch + type amount chars + TAB + type merchant + TAB + ENTER), but it under-represents real amount entry by ~1 keystroke and does **not** represent real Verdant manual entry.

| Case | Intended amount | Saved amount (artifact) | Merchant | Trigger→open (ms) | Trigger→saved (ms) | Open→saved (ms) |
|---|---:|---:|---|---:|---:|---:|
| debit_kopi_25k | 25000 | 5000 | KopiS | 97 | 1093 | 996 |
| credit_sintetis_150k | 150000 | 50000 | SINTETISA | 116 | 1139 | 1023 |
| debit_warung_45k | 45000 | 5000 | WarungS | 111 | 1372 | 1261 |
| debit_kopi_25k_r2 | 25000 | 5000 | KopiS | 113 | 1300 | 1187 |
| credit_sintetis_150k_r2 | 150000 | 50000 | SINTETISA | 113 | 1351 | 1238 |
| debit_warung_45k_r2 | 45000 | 5000 | WarungS | 138 | 1338 | 1200 |
| debit_kopi_25k_r3 | 25000 | 5000 | KopiS | 99 | 1331 | 1232 |
| credit_sintetis_150k_r3 | 150000 | 50000 | SINTETISA | 145 | 1365 | 1220 |
| debit_warung_45k_r3 | 45000 | 5000 | WarungS | 129 | 1299 | 1170 |
| debit_kopi_25k_r4 | 25000 | 5000 | KopiS | 121 | 1275 | 1154 |

**Medians / ranges (n=10):**

| Metric | Median | Min | Max |
|---|---:|---:|---:|
| Trigger → manual screen opened | 115 ms | 97 ms | 145 ms |
| Trigger → saved (simulated) | 1316 ms | 1093 ms | 1372 ms |
| Open → saved (includes ~0.5s scripted sleeps + adb input) | 1194 ms | 996 ms | 1261 ms |

## 5. Comparison (indicative only — not human/usability evidence)

| Path | Median trigger→saved | What was included | What was missing |
|---|---:|---|---|
| Detected (explicit intent, scripted consume) | 785 ms | sender post, listener parse/store, own notification post, explicit intent open, prefill render, immediate scripted consume | real shade tap, user find/read/verify, category/wallet selection, field correction, Verdant form/DB save, App Lock |
| Manual baseline (simplified screen, scripted input) | 1316 ms | activity launch, scripted amount+merchant entry, scripted save tap | real Verdant numpad/form, category (mandatory), wallet choice, date/note, human typing/hesitation, DB save, amount first-char artifact |

**Do not conclude "detected is ~1.7x faster for users" from these numbers.** Both are automation proxies on a simplified standalone spike. The detected path's biggest unknown is human verification/correction time (and the missing required category/wallet steps in real Verdant). The manual baseline is unrealistically easy (no category, no custom numpad, no real form). A real comparison needs instrumented Verdant build + human participants.

## 6. Step 2 — Permission & comprehension check (desk/automated walkthrough, no human testers)

### 6.1 Actual device steps observed (this run + prior Task 1/3 evidence)

1. **POST_NOTIFICATIONS (runtime, Android 13+/API 37):** granted via `adb shell pm grant dev.blly.verdant.notifspike android.permission.POST_NOTIFICATIONS` (and sender). Also requestable in-app via `requestPermissions(POST_NOTIFICATIONS, 1001)` (MainActivity button exists). No system dialog transcript captured in this run (permission was granted by adb). On a fresh install, user would see system permission dialog.
2. **Notification Listener special access:** enabled via `adb shell cmd notification allow_listener dev.blly.verdant.notifspike/dev.blly.verdant.notifspike.SpikeNotificationListenerService` (confirmed in `settings get secure enabled_notification_listeners`). App can open settings via `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS` (button exists; intent launched successfully on device during this run). 
3. **Revocation (observed earlier, Task 1 §9):** `cmd notification disallow_listener` removed component; MainActivity `onResume` detected listener disabled and cleared drafts (`listener_revoked_cleared_drafts`). Disconnect-callback revocation detection was racy in spike implementation; on-resume cleanup was effective.
4. **Funnel as a real user would experience it:** install APK (sideload/unknown-sources friction) → open app → grant POST_NOTIFICATIONS → navigate to system Notification Access settings → find "Verdant Notif Spike"/listener and enable → accept system warning about notification access (wording not captured; uiautomator dump returned "null root node" during this run) → return to app → app shows listenerEnabled/postNotificationsGranted.

### 6.2 System wording / UI capture status

- `uiautomator dump` failed with `ERROR: null root node returned by UiTestAutomationBridge` on 2026-12-31 during this session (reproduced multiple times), so no notification-access settings text dump was captured.
- No personal notification text was dumped.

### 6.3 Comprehension/trust/drop-off risks (desk assessment, not measured)

- **Drop-off risks:** multi-step funnel (sideload trust + POST_NOTIFICATIONS + special Notification Access settings + scary system warning). The special-access step is off the normal permission flow and easy to abandon.
- **Trust risks:** sideloaded APK requesting Notification Access is a high-trust ask; Play Protect/unknown-sources warnings may amplify concern. Users may reasonably fear OTP/message surveillance.
- **Comprehension risk:** users may not understand that native allowlist filtering means non-allowlisted notifications are dropped before parsing/storage. The app must explain this plainly.
- **Revocation clarity:** disabling listener access must visibly stop detection and clear pending drafts (spike does clear on resume; disconnect callback was racy).

### 6.4 Required small-n protocol (to run later, not executed)

Run with 3–5 internal testers on real device builds (not this automated run). Do not invent quotes.

| Field | What to capture |
|---|---|
| Participant | pseudonym/role (no PII) |
| Device/OEM | model, Android version |
| Install path | sideload steps, any Play Protect/unknown-sources prompt shown |
| Funnel completion | completed yes/no; step where stopped |
| Time to complete | minutes/seconds |
| Verbatim quotes | "What do you think this permission allows?" / "What worries you?" / "Would you enable this?" / "How would you turn it off?" |
| Comprehension check | can explain what is read/not read (allowlisted financial apps only; no OTP/message content stored) |
| Revocation check | can disable and confirm detection stops |
| Trust notes | sideload trust concerns, Play Protect reaction |

## 7. Step 3 — Duplicate-entry probe

### 7.1 Observed spike behavior (real device, synthetic)

Sequence executed:

1. Posted synthetic debit (Kopi Sintetis Rp25.000) via sender. Spike created draft `d-myat9prf-1` and posted own notification.
2. Opened draft via explicit intent and consumed it (simulated Save): `draft_consumed_simulated_save draftId=d-myat9prf-1 existed=true auto=true`.
3. Posted the same synthetic debit again (same mode/content). Spike created a **new** draft `d-myata9zr-2` (`draft_created ... amount=25000 template=synthetic_qris_v1`) and posted a new own notification. **No duplicate warning, no block, no "already recorded" signal.**

This confirms the current standalone spike has no duplicate-entry guard after a draft has been consumed/removed.

### 7.2 Scenario asked by plan (manual-first then tap)

Plan asks for: "user already recorded the transaction manually before tapping the detection notification..." In current spike, prefill opens with no duplicate check. Because the spike has no real transaction DB, it cannot check Verdant transactions. The gap is the same: no warning/guard exists.

### 7.3 Production guard proposal (design only, not implemented)

- On draft prefill load (before showing Save as primary action), query local transactions for possible duplicates: same direction/type + same amount + same/normalized merchant (or same package mapping) + transaction date within a small window (e.g. same day, or ±1 day configurable). Also consider same notification/dedupe hash already consumed.
- If match found: show a visible non-blocking warning ("Possible duplicate: similar transaction already recorded") with matched transaction summary and explicit actions: **Review existing** / **Save anyway** / **Discard draft**. Never auto-save, never silently block.
- Distinguish dedupe cases: (a) same notification repost/group update -> draft dedupe/collapse (already handled in spike); (b) manual-entry already exists -> warning at prefill/save time; (c) same transaction detected from bank + e-wallet -> warning, not auto-delete.
- Keep raw notification text out of duplicate UI/logs; compare structured fields only.
- Record user choice for telemetry only if privacy policy allows (no raw text).

## 8. Limitations (explicit)

- **No human testers.** No comprehension, trust, or real-usability timing was measured. All timings are scripted automation.
- **Not Verdant integration.** Standalone spike app, not Expo/React Native Verdant. No real AddTransaction form, no category picker, no wallet picker, no App Lock overlay, no `transaction.service` save, no DB.
- **No real shade tap in timed runs.** Detected-path timings used explicit `am start` intent delivery equivalent to PendingIntent content intent. One exploratory real shade tap attempt failed to deliver the draftId intent (draft was cleaned as orphan); this was not debugged further.
- **Manual baseline is simplified and flawed as input proxy.** The custom `ManualEntryActivity` omitted required category/wallet/date/DB steps and had an automation focus bug that dropped the first amount digit in all 10 scripted runs. It is not comparable to real Verdant manual entry.
- **No real bank app / no real notifications.** All cases from synthetic sender `id.spike.bankalpha`.
- **uiautomator dump broken on device during session.** `ERROR: null root node returned by UiTestAutomationBridge` prevented UI text capture for permission/settings screens. No personal notification content was dumped.
- **Small sample / narrow templates.** 10 detected + 10 manual scripted runs, only 3 synthetic templates repeated. No OEM/background/battery variation, no burst timing, no App Lock case.
- **Clock source.** Device `date +%s%3N` used for command triggers; logcat epoch used for app events (same device clock).

## 9. Evidence artifacts / commands

- Spike source (not in repo): `/tmp/opencode/notif-spike/`
- Timing scripts (not in repo): `/tmp/opencode/notif_spike_timing.py`, `/tmp/opencode/notif_spike_manual3.py`
- Raw results (local): `/tmp/opencode/notif_spike_timing2.jsonl`, `/tmp/opencode/notif_spike_manual3.jsonl`
- Rebuild commands (offline): `JAVA_HOME=/home/bal/App/android/jdks/jdk-17.0.2 ANDROID_HOME=/home/bal/App/android/Sdk /home/bal/.gradle/wrapper/dists/gradle-8.11.1-bin/bpt9gzteqjrbo1mjrsomdt32c/gradle-8.11.1/bin/gradle :app:assembleDebug --offline`
- Listener check: `adb -s 27191JEGR12158 shell settings get secure enabled_notification_listeners`
- Package check: `adb -s 27191JEGR12158 shell dumpsys package dev.blly.verdant.notifspike | grep versionName`

## 10. Next steps (for real Task 4 closure)

1. Run small-n human test (3–5 internal testers) using the protocol in §6.4; capture verbatim quotes and real tap/verify/correct times.
2. Instrument a Verdant-integrated build (Expo module + real AddTransaction prefill) and measure real manual vs detected path including category selection, wallet mapping, App Lock unlock, and DB save.
3. Validate real shade tap path (not explicit intent) with stable UI automation or manual stopwatch.
4. Implement and test duplicate-warning guard in Verdant prefill path (design in §7.3).
5. Capture permission system warning wording on a device where uiautomator/accessibility dump works, or via manual screenshot/redaction.

## 11. Follow-up closure pass (2026-12-31, continued) — real shade tap, duplicate guard prototype, permission/funnel edges

This pass closes the remaining Task 4 spike gaps that are feasible in the standalone spike. It does **not** claim Verdant/Expo integration, real bank notifications, or human usability validation.

### 11.1 Real notification shade tap path (investigated + verified)

**Question:** why did the earlier exploratory shade tap produce no `prefill_opened` and `orphan_draft_cleaned`?

**Evidence from investigation (code + device):**
- `OwnNotificationHelper.contentPendingIntent` builds an explicit `Intent(MainActivity)` with action `dev.blly.verdant.notifspike.action.OPEN`, extra `draftId`, and flags `FLAG_ACTIVITY_SINGLE_TOP|FLAG_ACTIVITY_CLEAR_TOP`. `MainActivity` is `singleTop` and handles `onNewIntent`/`onCreate` by calling `handleIntent()` before `refreshAndCleanup()`. The PendingIntent carries the draftId (confirmed by `dumpsys notification --noredact`: contentIntent exists for draft `d-myata9zr-2`, extras include `draftId=String (d-myata9zr-2)`).
- The earlier failure signature (`orphan_draft_cleaned` and no `prefill_opened`) means MainActivity resumed with an intent that did **not** contain the draftId. That is consistent with tapping the wrong shade row / not delivering the notification content PendingIntent (the shade also contained synthetic sender notifications `id.spike.bankalpha` 1001/1002/1003). The spike code path itself was not the cause.
- Real spike bug found and fixed in `/tmp/opencode/notif-spike`: `refreshAndCleanup()` aggressively deleted drafts when the own notification was no longer active. This was unsafe because a content-intent tap auto-cancels the notification (`autoCancel=true`, REASON_CLICK) while the draft must survive for prefill review; it could also wipe a draft when MainActivity resumed without the draftId. **Fix:** removed orphan-draft deletion based on missing active own notification; TTL + explicit consume/ignore/dismiss/discard/revoke are the cleanup backstops. Added diagnostic logs: `handle_intent action=... draftId=... autoConsume=...` and `refresh_cleanup openedDraftId=... activeDrafts=... activeOwnNotifs=... expired=...`.

**Rebuild/install (offline):**
- `JAVA_HOME=/home/bal/App/android/jdks/jdk-17.0.2 ANDROID_HOME=/home/bal/App/android/Sdk /home/bal/.gradle/wrapper/dists/gradle-8.11.1-bin/bpt9gzteqjrbo1mjrsomdt32c/gradle-8.11.1/bin/gradle :app:assembleDebug --offline` (BUILD SUCCESSFUL)
- `adb -s 27191JEGR12158 install -r /tmp/opencode/notif-spike/app/build/outputs/apk/debug/app-debug.apk` (Success)

**Real shade tap proof (device UI, adb-controlled):**
1. Posted synthetic debit via sender: `adb -s 27191JEGR12158 shell am start -n id.spike.bankalpha/.SendActivity --es mode debit`.
2. Observed draft creation: `draft_created id=d-myatsa6i-1 type=expense amount=25000 template=synthetic_qris_v1` at `1798676899.730` (device epoch logcat), T0 command=`1798676899307` ms, post->draft=423ms. Own notification posted (`notificationId=1026143540`).
3. Expanded shade and located actual spike row via UI dump: `cmd statusbar collapse` / `cmd statusbar expand-notifications` / `uiautomator dump /sdcard/spike_uidump2.xml` (worked in this state). UI dump showed `Transaction detected` / `Tap to review and fill the form. Nothing is saved automatically.` bounds `[231,715][996,765]` and `[231,786][996,889]` in `com.android.systemui`; tapped content area `input tap 500 800` (above actions container starting at y=889, not the Ignore action).
4. Result logs (epoch):
   - `TAP_T0=1798676940357`
   - `handle_intent action=dev.blly.verdant.notifspike.action.OPEN draftId=d-myatsa6i-1 autoConsume=false` at `1798676940.513` (+156ms)
   - `prefill_opened draftId=d-myatsa6i-1 type=expense amount=25000 template=synthetic_qris_v1` at `1798676940.522` (+165ms)
   - `refresh_cleanup openedDraftId=d-myatsa6i-1 activeDrafts=1 activeOwnNotifs=0 expired=0` at `1798676940.522/0.525` (draft survived despite auto-cancelled notification)
   - `own_notification_clicked_keep_draft draftId=d-myatsa6i-1 reason=1` at `1798676940.533` (+176ms, REASON_CLICK)

**Additional real shade tap proof (before fix build, stale draft):** with existing draft `d-myata9zr-2` visible in shade, `TAP_T0=1798676516611`, `prefill_opened draftId=d-myata9zr-2 ...` at `1798676516.709` (+98ms), `own_notification_clicked_keep_draft reason=1` at `1798676516.724`. This confirms the PendingIntent delivery path worked on-device; the earlier exploratory failure was a wrong-target tap / procedure issue.

**Interpretation:** real shade tap -> PendingIntent -> MainActivity prefill works on Pixel 6a/API 37 for the spike notification. The previous miss was not a PendingIntent/content-intent bug. The orphan-cleanup race/over-deletion was a real spike bug and is fixed in spike source.

### 11.2 Duplicate-entry guard prototype (standalone spike only)

**Implementation (spike-only, not Verdant):**
- Added `SpikeTxStore.kt` (SharedPreferences `spike_quick_insert_txs`, structured records only: `type, amount, merchantNormalized, merchantDisplay, transactionDate, savedAt, sourceDraftId`; no raw notification text/title).
- On prefill open, spike checks for possible duplicate: same `type` + same `amount` + same normalized merchant + same local day or ±1 calendar day.
- On Save (`Consume shown draft (simulate Save)` / `ACTION_SAVE`), if duplicates exist the save is blocked and warning is shown (non-blocking choice, no auto-save).
- Warning UI: visible "⚠ Possible duplicate: similar transaction already recorded (...)" plus actions **Review existing** / **Save anyway (duplicate override)** / **Discard draft**. `Save anyway` records tx and removes draft; `Discard` removes draft without tx record.
- Added automation actions for deterministic evidence: `ACTION_SAVE`, `ACTION_SAVE_ANYWAY`, `ACTION_DISCARD`, `ACTION_CONSUME` (now also records tx).

**Probe sequence (real device, synthetic):**
1. Posted debit (`id.spike.bankalpha` mode `debit`, Kopi Sintetis Rp25.000) -> `draft_created id=d-myau0u40-1 type=expense amount=25000 template=synthetic_qris_v1` (1798677298.811).
2. Saved draft D1 via CONSUME action -> `draft_consumed_simulated_save draftId=d-myau0u40-1 existed=true auto=true txId=tx-myau0z5c-1` (1798677305.331).
3. Posted same synthetic debit again -> new draft `d-myau13mq-2` created (1798677311.147). (No repost-window dedupe because D1 was removed after save; this models "user already recorded / re-detected" case.)
4. Opened D2 (explicit intent, same prefill path) -> `duplicate_warning action=prefill_open draftId=d-myau13mq-2 matches=1 firstReason=same_day_same_type_amount_merchant` and `prefill_opened ...` (1798677318.890).
5. Tried normal Save (`ACTION_SAVE`) -> blocked: `duplicate_warning action=save_blocked draftId=d-myau13mq-2 matches=1 firstReason=same_day_same_type_amount_merchant` (1798677325.390); draft remained (`activeDrafts=1`).
6. Chose Save anyway (`ACTION_SAVE_ANYWAY`) -> `draft_consumed_simulated_save draftId=d-myau13mq-2 existed=true override=true txId=tx-myau1jea-2` (1798677331.572).
7. Posted same debit again -> draft `d-myau1ojt-3` (1798677338.252).
8. Opened D3 -> `duplicate_warning action=prefill_open draftId=d-myau1ojt-3 matches=2 firstReason=same_day_same_type_amount_merchant` (1798677344.707).
9. Discarded D3 (`ACTION_DISCARD`) -> `draft_discarded_simulated_cancel draftId=d-myau1ojt-3 existed=true` (1798677350.838); no tx record added.
10. Confirmed tx store contains exactly 2 records (the two saves) and no record for discarded D3.

**Result:** duplicate warning/blocking/override/discard flow works in standalone spike prototype. This is design evidence only; Verdant integration would need a real transaction DB query, UI in AddTransaction prefill, and category/wallet-aware duplicate presentation.

### 11.3 Permission wording / funnel edge checks

**System notification-access wording (captured partially):**
- Opened `android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS` on device and captured screenshot `/tmp/opencode/nl_settings.png` (OCR via `tesseract`): settings page title "Notification read, reply and c..." with "Verdant Notif Spike" listed.
- Tapped Verdant Notif Spike row (uiautomator dump unavailable: `ERROR: null root node returned by UiTestAutomationBridge`; used screenshot+OCR bounding box to locate row) and captured `/tmp/opencode/nl_warning.png`. OCR (garbled but readable) showed the per-app access screen: "Verdant Notif Spike / Verdant Quick Insert Spike / Allow notification access" and capability descriptions including "Real-time" ("Ongoing communication from apps in use, navigation, phone calls and more"), "Conversations" ("SMS, text messages and other communications"), "Notifications" ("May ring or vibrate..." / "Silent" / "Notifications that never make sound or vibrations"), and "See all apps / Change settings for each app that sends notifications". Exact pixel-perfect wording is in the screenshot; OCR was used only as local text extraction aid.
- Listener remained enabled after opening/back (`settings get secure enabled_notification_listeners` still contained `dev.blly.verdant.notifspike`).

**POST_NOTIFICATIONS denied edge (spike app only):**
- `adb -s 27191JEGR12158 shell pm revoke dev.blly.verdant.notifspike android.permission.POST_NOTIFICATIONS` (confirmed `granted=false`).
- Triggered synthetic `credit` sender notification. Logs: `own_notification action=post draftId=d-myau4dzd-4 notificationId=781027231` and `draft_created id=d-myau4dzd-4 type=income amount=150000 template=synthetic_transfer_in_v1` (1798677464.530/531). No crash.
- `cmd notification list` showed no visible `dev.blly.verdant.notifspike` notification (`NO_SPIKE_NOTIF_VISIBLE`) — OS suppressed posting without POST_NOTIFICATIONS, but spike did not crash and draft was still created in store.
- Restored: `adb -s 27191JEGR12158 shell pm grant dev.blly.verdant.notifspike android.permission.POST_NOTIFICATIONS` (confirmed granted). Test draft discarded.

**Revocation/cleanup confirmation:** existing evidence (Task 1/3/4 earlier) showed `cmd notification disallow_listener` + onResume clears drafts. During this pass, toggling listener off/on also triggered `listener_disconnected enabled=false` / `listener_disconnected_revoked_cleared_drafts` (observed during debugging) — confirming drafts are cleared when access is revoked/disabled. (Listener toggle was restored to enabled.)

### 11.4 Updated limitations / next steps

- **Still not measured:** human shade-find/read/verify/edit timing, comprehension/trust, real Verdant AddTransaction category/wallet/DB/App Lock flow, real bank notification templates on-device.
- **Real shade tap now verified** for the spike's own notification (content PendingIntent delivered draftId; prefill opened). Earlier miss was procedure/targeting, not PendingIntent wiring.
- **Duplicate guard is spike-only prototype.** It uses an in-spike synthetic tx log, not Verdant DB. It proves UX/logic shape (warn, review, save anyway, discard) but not production integration.
- **Uiautomator dump is unreliable on this device/session** (`null root node` most of the time); shade/notification inspection worked once when shade was expanded. Screenshots + dumpsys notification/logcat used as evidence.
- **No secrets/raw notification text logged or stored.** Only structured fields/hashes/ids.
- **Device left clean:** `dev.blly.verdant.notifspike` listener enabled, POST_NOTIFICATIONS granted; `dev.blly.verdant` untouched (versionName 1.0.0). No reboot, no airplane mode, no tethering changes.
