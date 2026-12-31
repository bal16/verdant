# Notification Quick-Insert — Spike Decision (Task 5)

> **Date:** 2026-12-31 (desk synthesis; no new device tests).  
> **Status:** Spike evidence synthesis complete. **Production gate: NOT MET.** No production feature committed. **Owner decision (2026-12-31): Android-only accepted; conditional prototype continuation approved (limited Android opt-in, subset of senders, current GitHub Releases sideload channel); production GO still not granted.**

> **Scope:** Android-only notification quick-insert spike (`dev.blly.verdant.notifspike` standalone + synthetic sender), evaluated against [spec §8 gate](../superpowers/specs/2026-12-16-notification-quick-insert-research-design.md#8-gerbang-keputusan-go--no-go).
> **Evidence inputs (repo):** [notification-distribution-findings.md](./notification-distribution-findings.md) (Task 0), [notification-platform-findings.md](./notification-platform-findings.md) §8–§9 (Task 1/3), [notification-parser-findings.md](./notification-parser-findings.md) (Task 2), [notification-ux-results.md](./notification-ux-results.md) (Task 4), [notification-corpus.md](./notification-corpus.md), [plan](../superpowers/plans/2026-12-16-notification-spike-research.md).

## 1. Executive summary & recommendation

**Recommendation (spec §8 options): _Defer / conditional — not ready for production go/no-go._** If work continues, limit it to a **limited Android opt-in technical prototype (spike continuation), subset-of-senders only**, behind an explicit owner decision that accepts Android-only + sideload/manual-update distribution risk. **This is not a GO for production.** It is also **not a STOP for the spike concept**: the offline parse rule/corpus consistency and the standalone Android device chain are promising on synthetic data, but the evidence required by spec §8 for a production gate is materially incomplete.

**Why not GO (production):** parse accuracy is proven only on a small in-sample synthetic corpus (44 positive / 36 negative, 4 fictional template families) with no real bank/e-wallet held-out corpus; no human small-n permission/comprehension/timing study; no Verdant/Expo integration (no real AddTransaction prefill, no App Lock integration, no `transaction.service` DB save, no real category/wallet flow); timing numbers are automated proxies only and the manual baseline is a flawed simplified screen; duplicate guard exists only as standalone prototype; Play Store policy for this exact permission/use case is not confirmed as accepted (and Play channel is undecided by owner); OEM/battery/real-notification behavior and several spike bugs/races remain.

**Why not STOP:** deterministic offline parser scored 0 false positives / 0 field mismatches on the frozen negative+positive synthetic corpus; standalone device proof shows native allowlist drop before parse/store, private draft storage with structured fields/hashes only (no raw text), TTL/cleanup controls, draftId-only notification extras/PendingIntent, generic/secret/silent own notification, real shade tap delivered prefill on Pixel 6a (~165ms tap→prefill), and a duplicate-warning guard prototype behaved as designed. The core chain is technically plausible; the missing evidence is product/policy/integration/human validation.

**Conditional path (only if owner explicitly opts in):** continue as Android opt-in prototype for a *small subset of proven sender templates* (allowlisted packages), local-only, manual-entry fallback preserved, with the prerequisites in §6 completed before any production go/no-go review.

### 1.1 Owner decision recorded (2026-12-31)

- Owner explicitly accepted the **Android-only** limitation ("untuk issue kalau fitur ini android only saya tidak masalah") and directed work to continue along the conditional prototype path.
- Distribution remains the current **GitHub Releases sideload APK** channel; Play Store remains undecided and is not assumed.
- This satisfies only the Android-only acceptance gate item. **Production GO is still NOT granted**: the remaining gate items in §6 (real sender corpus/held-out evaluation, Verdant integration end-to-end, human small-n study, privacy/backup/redaction verification, bug fixes) are still required before re-evaluating production.
- Conditional workstreams were filed as GitHub issues (#3–#6) on 2026-12-31; they are prototype prerequisites, not a production commitment.

## 2. Evidence against spec §8 gate

Spec §8 (design): "akurasi nominal exact sangat tinggi pada corpus positif, nol false positive pada himpunan negatif, dedupe efektif, alur izin berhasil diselesaikan mayoritas partisipan uji kecil tanpa bantuan dan dengan pemahaman yang benar tentang batas akses, serta tidak ada temuan privasi/policy/distribusi yang menggugurkan." It also requires conscious Android-only and sideload/manual-update acceptance.

| Gate / metric | Measured value (evidence) | Caveat | Verdict |
|---|---|---|---|
| Parse accuracy (positive, exact fields) | 44/44 accepted; amount/type/merchant/date/all-exact 44/44 (100.0%); mean confidence amount 0.971, type 0.949, merchant 0.943, date 1.000, overall 0.966 (`notification-parser-findings.md` §3 "Measured score"). | **In-sample only** on frozen synthetic v1.0 corpus (80 cases, 44 pos / 36 neg, 4 fictional families; `notification-corpus.md` §1–§2, parser §5). No real bank/e-wallet held-out corpus; 100% does not imply real-bank coverage. | **Partially met (synthetic/in-sample only) — NOT sufficient for production** |
| Negative false positives / reject correctness | 0/36 negative false positives; reject-reason exact 36/36 (100.0%); per-reason breakdown all matched (`notification-parser-findings.md` §3, §4). | Same in-sample synthetic caveat; broad negative guards may over-reject legitimate real messages (`parser §5`). | **Met on frozen synthetic corpus only** |
| Dedupe / draft lifecycle | Offline: same-key repost, update-in-place, group collapse, TTL/orphan cleanup, no-persist-after-consume/ignore all PASS (TOTAL FAILURES 0, 68 tests pass) (`notification-platform-findings.md` §8.3). Device: same-key update in place (same draftId `d-myaqs7a0-3`, amount 25k→30k), repost dedupe within 10s, orphan cleaned on app start/reboot, TTL cleanup observed; `deleteIntent`/Ignore receiver removed drafts (`§9.4/9.5`). | Device group collapse had implementation limitation (two same-group drafts in quick sequence after representative notificationKeyHash rewrite; `§9.4`, `§9.6`). Real swipe/Clear All gesture not automated; reboot removed notification before manual dismissal (`§9.4`). Listener disconnect revocation race observed (`onListenerDisconnected` saw enabled=true; onResume cleared) (`§9.5/9.6`). | **Partially met (prototype), with known bugs** |
| Tap-to-prefill chain | Standalone device: synthetic sender → listener allowlist/native parse/store → own notification (draftId-only extras) → prefill shown. Real shade tap delivered PendingIntent draftId and opened prefill on Pixel 6a/API 37 (+165ms tap→prefill_opened; stale-draft proof +98ms) after fixing orphan-deletion race (`notification-ux-results.md` §11.1; platform `§9.3`). | Standalone spike only; no Verdant AddTransaction prefill, no Expo module, no App Lock overlay in real Verdant, no real DB save (`platform §9.4/9.6`). Earlier exploratory tap miss was procedure/targeting, fixed by better evidence + code fix in /tmp spike. | **Partially met (standalone) — NOT met for Verdant integration** |
| Permission funnel completion/comprehension | Listener enabled/disabled flows exercised on device; POST_NOTIFICATIONS granted/denied edge observed (denied: no crash, draft still created, no visible notification) (`ux §11.3`, platform `§9.4`). Settings page screenshot/OCR captured partially (`ux §11.3`). | **No human testers.** No completion-rate, no comprehension/trust measurement, no verbatim system-warning transcript (uiautomator dump unreliable). `allow_listener`/`disallow_listener` user-id behavior inconsistent on device (`platform §9.4`). | **NOT MET (unknown)** |
| Timing gain (detected vs manual) | Automated proxy: detected median trigger→saved 785ms (n=10); manual simplified median trigger→saved 1316ms (n=10) (`ux §3-5`). | **Not human/usability evidence.** Detected path used explicit intent (not shade interaction) and scripted immediate consume (prefill→save 183ms meaningless). Manual baseline used simplified spike screen, omitted required Verdant category/wallet/date/DB, and dropped first amount digit in all 10 runs (`ux §4, §5, §8`). No real Verdant manual baseline. | **Unknown / not credible for product decision** |
| Sideload/update acceptance | Current channel confirmed: GitHub Releases APK, tag-driven, manual install/update, no in-app updater; SHA256SUMS provided (`distribution-findings.md` §1). | No user acceptance measurement. Sideload requires unknown-sources + Play Protect risk (`distribution §1, §4`). | **Unknown** |
| iOS parity | iOS cannot read other apps' notifications via public API (platform findings §4, Apple UserNotifications docs). No parity promised. | Owner must consciously accept Android-only. | **Not met by design (Android-only) — requires explicit acceptance** |
| Privacy/policy/distribution showstoppers | No raw notification text persisted/logged in spike evidence; draftId-only extras; generic/secret notification; TTL/cleanup/revocation clearing observed (`platform §9.2-9.5`, parser §1). Play Protect/sensitive-permission sideload risk documented (`distribution §3`). | NLS reads all notifications at OS level before app allowlist; spike drafts in SharedPreferences (not encrypted), backup exclusion not verified in Verdant integration; JS parser bridge trade-off unresolved for production; Play restricted/special-permission review risk remains if Play considered (`§3-§4` below). | **No proven showstopper, but unresolved material risks** |

## 3. Privacy threat model (honest)

### 3.1 Access breadth vs actual handling

- **OS-level reality:** Android `NotificationListenerService` receives callbacks for notifications posted/removed/ranking changes; binding/manifest requires `BIND_NOTIFICATION_LISTENER_SERVICE` and service declaration (`Android NLS docs`, accessed 2026-12-31). The listener is therefore *technically capable of receiving all posted notifications* before app logic runs. This is the core privacy risk and cannot be described as "only bank notifications are readable" at OS level.
- **Spike mitigation (observed):** native package allowlist (`id.spike.bankalpha` only in spike) dropped non-allowlisted packages before parse/store; logs show `dropped_non_allowlisted ...` for real other packages and for own package (`platform §9.2/9.3`). Draft store kept only structured fields + domain-separated hashes (`notificationKeyHash/groupKeyHash/dedupeHash`), no raw title/text/notification key/group key (`platform §9.2, §9.3` XML example). Parser returned structured draft fields only (`parser §1`).
- **JS vs native parsing trade-off:** Task 2 chose TypeScript/JS parser for spike scoring feasibility (`parser §1`). This means a production JS-bridge design would expose raw text to JS boundary unless native pre-filter + strict no-persist/no-log/redaction are guaranteed; parser findings explicitly require moving parsing to Kotlin before shipping if redaction cannot be guaranteed (`parser §1`, "Native parsing may be required before shipping"). Current spike evidence is standalone native/Kotlin path; no Verdant JS bridge was tested.

### 3.2 Data minimization / leakage controls (evidenced)

| Control | Evidence | Caveat |
|---|---|---|
| Native allowlist before bridge/store | `dropped_non_allowlisted` observed for non-allowlisted packages (`platform §9.2/9.3`). | Spike allowlist contained only synthetic sender; production allowlist management/UI not built. |
| No raw notification text persisted | Draft prefs contained structured fields/hashes only (`platform §9.3`). | Standalone spike only; Verdant integration/storage path unverified. |
| No raw text logging | "No raw notification title/text logged" (`platform §9.3`); parser prohibits logging (`parser §1`). | Crash-reporter redaction not verified in Verdant app/3rd-party SDKs. |
| Draft TTL | TTL 15 min (`expiresAt-createdAt=900000ms`, `platform §9.3`; `draft-store.ts` TTL behavior in §8.1). | TTL is cleanup backstop, not encryption. |
| Draft cleanup | Consumed/ignored/dismissed/discarded/revoke cleared drafts; orphan cleaned on start after force-stop/reboot (`platform §9.4/9.5`, `ux §11.1/11.2`). | Reboot removed notification; draft survived until cleanup (window existed). DeleteIntent real swipe/Clear All not automated (`platform §9.4`). |
| Backup exclusion | Spike used app-private SharedPreferences with `allowBackup=false` in spike context (`platform §9.2`). | Verdant app currently has `android:allowBackup="true"` in generated manifest (`platform §1`); production draft storage must be explicitly excluded from backup/cloud extraction and verified. |
| Notification content/extras | Own notification generic title/body, visibility SECRET, lockscreenVisibility SECRET, publicVersion generic, extras only `draftId` (dumpsys evidence, `platform §9.3`). No amount/merchant/raw text/source package in extras. | Lock-screen visual not manually verified on secure lock screen; "SECRET" behavior still device/OEM dependent. |
| PendingIntent/deep link | Explicit PendingIntent to MainActivity with only `draftId`, `FLAG_IMMUTABLE` (`platform §9.2/9.3`, `ux §11.1`). | draftId is still an identifier in intent; no sensitive payload observed. |
| Revocation | Listener disable cleared drafts on resume; disconnect-revoke path observed during pass (`ux §11.3`, platform `§9.5`). | Disconnect callback race: saw `enabled=true` then cleaned on resume (`platform §9.5/9.6`). |

### 3.3 Residual risks

- OS receives all notifications in listener before allowlist filter; malicious/buggy implementation could exfiltrate. Trust boundary is the app code + distribution channel.
- Drafts are unencrypted in SharedPreferences (structured but still sensitive: amount/merchant/type/date). App-private storage reduces exposure but not against rooted/device-compromise/backup leakage.
- `draftId` appears in notification extras/intent and logs; IDs are opaque but present.
- Group-collapse bug and revoke-race indicate lifecycle edge cases; missed cleanup could leave stale drafts until TTL/resume.
- OEM notification listener restrictions/battery killers/work profile/low-RAM Android Q- limits can break feature silently (`platform §2`, `distribution §2`).
- Sideloaded APK trust: users must trust APK source and grant sensitive special access; Play Protect may warn/block (`distribution §3/§4`).
- Real bank templates may include more sensitive fields than synthetic corpus; parser over-broadness/under-broadness can create wrong drafts or miss transactions.

### 3.4 "Can this be explained truthfully to a lay user?" test

**Verdict: only with narrow, explicit disclosure — not with a vague marketing claim.** A truthful explanation must say: "Verdant can read notifications from apps you choose (e.g., selected bank/e-wallet apps) so it can suggest a transaction draft. Android gives notification-access apps technical access to notifications; Verdant filters to selected apps and does not save notification text, but you should only enable this if you trust Verdant. Verdant does not auto-save transactions and does not send notification text to a server." If we cannot show this clearly in-product, do not ship.

**Proposed user-facing disclosure (draft, for future prototype only):**

*English (settings/rationale):* "Turn on Notification Quick Insert (Android only, optional). Verdant reads notifications only from bank/e-wallet apps you select to prefill a transaction draft. Verdant never auto-saves transactions. Notification text is not uploaded and is not stored; only the draft fields (amount, type, merchant, time) are kept temporarily on your device and deleted after you save, ignore, dismiss, or after a short timeout. Android’s Notification Access permission is powerful—other notifications may be technically visible to the service before filtering—so enable this only if you trust Verdant. You can turn it off anytime in Android Settings."

*Bahasa Indonesia (settings/rationale):* "Aktifkan Quick Insert dari notifikasi (khusus Android, opsional). Verdant membaca notifikasi hanya dari aplikasi bank/e-wallet yang Anda pilih untuk mengisi draf transaksi. Verdant tidak pernah menyimpan transaksi otomatis. Teks notifikasi tidak dikirim ke server dan tidak disimpan; hanya field draf (nominal, jenis, merchant, waktu) disimpan sementara di perangkat Anda lalu dihapus setelah disimpan, diabaikan, ditutup, atau kedaluwarsa. Izin Akses Notifikasi Android bersifat sensitif—secara teknis notifikasi lain bisa terlihat oleh layanan sebelum disaring—jadi aktifkan hanya jika Anda percaya Verdant. Anda bisa mematikan kapan saja di Pengaturan Android."

**In-app rationale snippet (short, before system settings):** "Verdant needs Android Notification Access to detect transaction notifications from apps you choose. It will suggest a draft; you review and save manually. No notification text is sent or stored." / "Verdant butuh Akses Notifikasi Android untuk mendeteksi notifikasi transaksi dari app yang Anda pilih. Verdant hanya mengisi draf; Anda tetap memeriksa dan menyimpan manual. Teks notifikasi tidak dikirim atau disimpan."

**Explicit statement:** The current spike standalone implementation **does not yet satisfy production controls**. Missing/not-yet-verified for production: Kotlin-native parser decision finalized for production (or proven-safe JS bridge with redaction), Verdant backup exclusion/data-extraction rules for draft storage, encrypted-at-rest decision for drafts, crash-reporter redaction verification, real Verdant App Lock/lock-screen behavior, real permission wording/comprehension test, OEM behavior, and end-to-end Verdant integration.

## 4. Distribution / policy (primary sources)

### 4.1 Current distribution reality (Task 0)

- Release channel is GitHub Releases APK, tag-driven (`vX.Y.Z`), manual download/install; no in-app updater; signed/debug fallback + SHA256SUMS (`distribution-findings.md` §1). Users must sideload (unknown sources) and manually update.
- Play Store channel is undecided by owner (constraint repeated in spec §3 and plan Global Constraints). This decision doc does **not** choose Play.

### 4.2 Primary-source findings (accessed 2026-12-31)

| Source | What is explicitly stated (relevant) | Implication for this spike |
|---|---|---|
| Android `NotificationListenerService` reference (https://developer.android.com/reference/android/service/notification/NotificationListenerService, accessed 2026-12-31) | Service receives callbacks when notifications posted/removed/ranking changed; extend by declaring service with `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE` and intent filter `android.service.notification.NotificationListenerService`. "Notification listeners cannot get notification access or be bound by the system on low-RAM devices running Android Q (and below). The system also ignores notification listeners running in a work profile." Also notes `default_filter_types`/`disabled_filter_types` metadata (API 31+) and main-thread callbacks from N onward. | Confirms special bound-service model, manifest requirement, work-profile/low-RAM limits, and available type-filter minimization lever. Not a Play policy approval. |
| Android Request special permissions (https://developer.android.com/training/permissions/requesting-special, accessed 2026-12-31) | "Some examples of special permissions include..." (exact alarms, draw over other apps, all storage data). "Apps that declare a special permission are shown in the Special app access page in system settings..." user grants via system settings flow. "Different than install-time permissions and runtime permissions." | NLS access is handled via special access/settings flow (consistent with NLS docs). Page gives examples, not an exhaustive list; do not claim NLS is named there. |
| Play Console Help — Permissions and APIs that Access Sensitive Information (https://support.google.com/googleplay/android-developer/answer/9888170?hl=en, accessed 2026-12-31) | Defines restricted/sensitive permissions handling: "Restricted Permissions... subjecting them to additional requirements..." "Direct users to the system settings page for approval of special permissions..." "Respect user choices..." "Provide a reasonable effort to accommodate users who do not grant access..." "Requests must be necessary..." "Use of permissions in violation of Google Play Malware policies..." prohibited. Page includes specific policy sections for All Files Access, SMS/Call Log, Accessibility API, QUERY_ALL_PACKAGES etc. **No explicit mention of "notification listener" / `BIND_NOTIFICATION_LISTENER_SERVICE` found by text search of the fetched page (2026-12-31).** | Cannot claim explicit Play approval or explicit Play ban from this page. If distributed on Play, the feature would still need to satisfy restricted/special-permission principles (necessity, in-context disclosure, settings flow, graceful denial, no manipulation) and any app-review/declaration requirements current at submission time. Accessibility policy is *not* the same API; do not use Accessibility. |
| Play Protect (https://support.google.com/googleplay/answer/2812853?hl=en, accessed 2026-12-31) | "It may prevent an application from being installed that is unverified and uses sensitive device permissions that are commonly targeted by scammers to commit financial fraud." Also warns/scans sideloaded apps, may reset permissions/deactivate/remove harmful apps. | Direct sideload risk for an unverified APK requesting sensitive notification access. Task 4/rollout must expect Play Protect friction and user trust drop. |

**What is not found / not decided:** No primary-source statement found in 9888170 (fetched 2026-12-31) that names NotificationListenerService as allowed or disallowed for finance apps. No Play submission/declaration outcome exists. Therefore Play Store distribution remains **undecided and unproven**.

**Policy/distribution conclusion:** Current realistic channel for any continued spike/prototype is **GitHub Releases sideload APK only**, with explicit sideload/Play Protect/manual-update risk disclosure. A future Play Store channel would require: (1) owner decision to pursue Play, (2) fresh primary-source policy review at submission time, (3) a restricted/special-permission justification and in-product disclosure/alternative path, (4) confirmation that the app's use case passes Play review, and (5) no use of Accessibility API as workaround.

## 5. Gaps / blockers before any production GO

1. **Verdant integration missing (blocker):** Expo native module bridge, real AddTransaction prefill route/store wiring, App Lock overlay behavior, `transaction.service` atomic save path, category/wallet UX in real form (`platform §9.6`, `ux §8/10`).
2. **Real corpus + held-out evaluation missing (blocker):** only synthetic v1.0 (80 cases, 4 fictional families). Need real-bank/e-wallet template corpus (syntheticized/redacted where needed), held-out split, and per-sender accuracy/abstention metrics (`parser §5`, `corpus §1`).
3. **Human small-n study missing (blocker):** permission comprehension/trust, shade-find/tap/verify/edit timing, correction rate, duplicate confusion (`ux §6.4, §8, §10`).
4. **Real timing baseline missing (blocker):** Verdant manual flow including category (mandatory), wallet, date/note, App Lock, DB save (`ux §5, §8`).
5. **Duplicate guard not in Verdant (blocker):** only standalone prototype with synthetic tx log (`ux §11.2`).
6. **Known spike bugs/races (blocker):** group-collapse duplicate edge; listener disconnect revocation race; orphan cleanup previously over-deleted (fixed in /tmp spike source, not in Verdant) (`platform §9.4-9.6`, `ux §11.1`).
7. **Backup exclusion / storage hardening unverified (blocker):** Verdant manifest currently `allowBackup="true"` (`platform §1`); draft storage must be excluded from backup/cloud extraction and verified.
8. **Crash-reporter/redaction unverified (blocker):** no proof raw notification payload never enters logs/crash reporters/JS errors in Verdant build (`parser §1`).
9. **Kotlin vs JS parsing final decision (blocker):** production must not cross raw payload into JS unless safety proven; otherwise parse in Kotlin (`parser §1`).
10. **Play policy/review path unresolved (blocker for Play):** no NLS-specific Play approval evidence; owner has not chosen Play (`§4`).
11. **OEM/battery/reliability untested:** battery killer, work profile, low-RAM, aggressive OEMs, real background delivery (`platform §5, §9.6`).
12. **Real shade gesture / UX on actual notifications untested at scale:** only one verified real tap proof in spike; no burst/grouped/banked-app-real-notification matrix.

### 5.1 Prototype progress since decision (2026-12-31)

- Integrated prototype wiring landed on the spike branch (variant `dev.blly.verdant.spike`): Expo native listener module, prefill route/form, real duplicate warning (Review existing / Save anyway / Discard), settings allowlist/status/disclosure UI; real-device smoke verified save, duplicate override, discard, and allowlist removal (§10 platform findings).
- Draft SharedPreferences backup/device-transfer exclusion implemented via config plugin and APK-verified (`plugins/with-quick-insert-backup.js`; `@xml/verdant_backup_rules` / `@xml/verdant_data_extraction_rules`); see platform findings §11.
- Prototype encryption-at-rest decision recorded: accept app-private unencrypted short-TTL draft prefs for prototype; Keystore-backed encryption or SQLCipher required before production. Crash-reporter audit: no crash/analytics SDK is currently installed; native logs use metadata-only `SafeLog`; if a reporter is added it must redact raw payloads and be re-verified.
- Production gate still **NOT MET**: remaining blockers include real/redacted held-out bank corpus, human small-n comprehension/timing study, encryption/redaction implementation verification, wallet mapping UI, Review-existing navigation, App Lock device pass, and OEM behavior.

## 6. Recommendation & required next gate

**Decision now:** **Defer production go/no-go. Conditional prototype continuation only.**

- **Production GO:** NO.
- **STOP spike:** NO.
- **Conditional continuation:** YES, only as limited Android opt-in technical prototype, subset of proven senders, synthetic/redacted corpora, no auto-save, no Play distribution claim.

**Next gate (must all be true before re-evaluating production GO):**
- Owner explicitly accepts Android-only and sideload/manual-update risk (or separately approves a Play path with policy review).
- Realistic sender subset selected; held-out corpus shows very high exact-field accuracy and zero false positives on negative set for that subset.
- Verdant-integrated prototype passes end-to-end test (real AddTransaction prefill, App Lock, DB save, duplicate guard, backup exclusion, revocation cleanup).
- Small-n human study shows acceptable permission comprehension and no material trust/safety confusion; timing measured on real Verdant flow.
- Privacy controls verified: no raw payload logs/crash reports, draft backup exclusion, explicit disclosure copy approved, deletion/revocation behavior validated.
- Known spike bugs fixed and regression-tested.

## 7. If conditional GO path continues — first production issues to file (conditional, not committed)

> File these only if owner explicitly approves continuing. They are **not** a production commitment.

1. **Issue: Draft persistence & privacy hardening (Verdant integration prerequisite).** Add private pending-draft storage for Verdant (schema/storage decision recorded), TTL/cleanup, consume/ignore/dismiss/revoke/orphan lifecycle, backup/cloud-extraction exclusion verified, encryption-at-rest decision, no raw notification payload persisted/logged. Include migration only if DB table is chosen.
2. **Issue: Android native notification-listener module (Expo dev build).** Implement Kotlin `NotificationListenerService` + Expo module bridge with native package allowlist/filtering, listener status/settings intents, POST_NOTIFICATIONS flow, draftId-only explicit PendingIntent/deleteIntent, generic/secret/silent own notification, revocation/disconnect handling; no Accessibility API.
3. **Issue: Settings UI + allowlist + privacy disclosure.** User-facing opt-in flow, per-app allowlist (subset senders), in-app rationale, special-access settings handoff, deny/revoke graceful fallback, disclosure copy (ID/EN), and "no auto-save/manual fallback" messaging.
4. **Issue: Parser hardening & placement decision.** Freeze real/redacted sender corpora (held-out), port/tighten rules for selected subset, decide Kotlin-native parsing for production (preferred) vs proven-safe bridge, add redaction/crash-report tests, and document abstention/ambiguity policy.

## 8. Sources (accessed 2026-12-31)

Primary / official:
- Android Developers, `NotificationListenerService` reference — https://developer.android.com/reference/android/service/notification/NotificationListenerService (accessed 2026-12-31)
- Android Developers, Request special permissions — https://developer.android.com/training/permissions/requesting-special (accessed 2026-12-31)
- Google Play Console Help, Permissions and APIs that Access Sensitive Information — https://support.google.com/googleplay/android-developer/answer/9888170?hl=en (accessed 2026-12-31)
- Google Play Help, Use Google Play Protect to help keep your apps safe & your data private — https://support.google.com/googleplay/answer/2812853?hl=en (accessed 2026-12-31)
- Apple Developer, User Notifications framework — https://developer.apple.com/documentation/usernotifications (accessed 2026-12-25; cited in `notification-platform-findings.md` §4)

Repo evidence (local):
- `docs/research/notification-distribution-findings.md` (Task 0, accessed 2026-12-25 sources noted inside)
- `docs/research/notification-platform-findings.md` §8–§9 (Task 1/3)
- `docs/research/notification-parser-findings.md` (Task 2)
- `docs/research/notification-corpus.md` (frozen v1.0)
- `docs/research/notification-ux-results.md` (Task 4)
- `docs/superpowers/specs/2026-12-16-notification-quick-insert-research-design.md` (§4, §6, §8)
- `docs/superpowers/plans/2026-12-16-notification-spike-research.md` (Task 5 gate)
