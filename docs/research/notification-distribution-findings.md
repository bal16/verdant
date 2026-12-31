# Notification Quick-Insert — Distribution, Sideload & Policy Desk Check (Task 0)

> Desk research only; no device testing yet. Sources accessed 2026-12-25. Items marked **Verify on device** are hypotheses for Task 1/4, not confirmed behavior.

## 1. Current release & update channel (repo facts)

- `.github/workflows/release.yml` is tag-driven (`vX.Y.Z`) and publishes Android artifacts to **GitHub Releases**: `verdant-<version>.apk` (signed release APK when signing secrets are configured) or `verdant-<version>-debug.apk` (fallback debug APK, marked prerelease), plus `SHA256SUMS`.
- There is no in-app update checker or `expo-updates` runtime configuration in the repo; updates require the user to download and install a newer APK manually. Release notes include `sha256sum -c SHA256SUMS` instructions.
- Consequence: users must sideload the APK (enable "install unknown apps" for the browser/file manager), may see Play Protect prompts, and must re-install each update manually.

## 2. Android Notification Listener constraints (official docs)

Source: <https://developer.android.com/reference/android/service/notification/NotificationListenerService>

- A listener is a `Service` declared in the manifest with `android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"` and an intent filter for `android.service.notification.NotificationListenerService` (docs example also sets `android:exported="false"`).
- The service receives calls when notifications are posted, removed, or re-ranked; it should wait for `onListenerConnected()` before operating.
- **Device/profile limits:** notification listeners cannot get access or be bound on low-RAM devices running Android Q (API 29) or below; the system ignores listeners running in a work profile, and a `DevicePolicyManager` may block work-profile notifications.
- **Notification-type filters (API 31+):** the service can declare `android.service.notification.default_filter_types` and `android.service.notification.disabled_filter_types` metadata. Types include `ongoing`, `conversations`, `alerting`, `silent`. Disabled types appear off/disabled in the user UI. This is a privacy-minimization lever (e.g. request only `alerting`), but exact metadata syntax/behavior must be verified on the target Android version (**Verify on device**).
- The docs' `REASON_*` constants confirm system callbacks for user dismissal (`REASON_CANCEL`), clear-all (`REASON_CANCEL_ALL`), click (`REASON_CLICK`), etc., but this is about listener callbacks for other apps' notifications, not our own notification's `deleteIntent`.

### Special access & runtime permission

- Source: <https://developer.android.com/training/permissions/requesting-special> — special permissions are granted from **Settings > Apps > Special app access**, with no permission dialog. Recommended flow: declare in manifest, show an in-app rationale with opt-out and instructions, send the user to the settings page via intent, re-check in `onResume()`, and gracefully degrade if denied. "There may be policy implications to adding them in your app."
- Source: <https://developer.android.com/develop/ui/views/notifications/notification-permission> — Android 13 (API 33)+ requires the runtime `POST_NOTIFICATIONS` permission to post our own notifications; newly installed apps have notifications off by default; request in context and check `areNotificationsEnabled()`.

### Own-notification lifecycle

- Source: <https://developer.android.com/reference/android/app/Notification#deleteIntent> — `deleteIntent` is "The intent to execute when the notification is explicitly dismissed by the user, either with the 'Clear All' button or by swiping it away individually." The docs do not promise it fires on reboot, app force-stop, or OEM-specific clear paths. **Verify on device** for Clear All, reboot, and OEM skins; keep TTL/orphan cleanup as a fallback.
- Source: <https://developer.android.com/reference/android/service/notification/NotificationListenerService> and <https://developer.android.com/reference/android/app/Notification> — any app with notification-listener access receives `StatusBarNotification` including the `Notification.extras` bundle. Therefore our own notification's extras/PendingIntent/deep link must carry only a draft ID, never amount/merchant/raw text.

## 3. Play Protect & Play Store policy position

- Source: <https://support.google.com/googleplay/answer/2812853> — Play Protect checks apps from sources other than Play, warns about potentially harmful apps, may deactivate/remove them, and "may prevent an application from being installed that is unverified and uses sensitive device permissions that are commonly targeted by scammers to commit financial fraud." Users may optionally send unknown apps to Google for scanning. This is a real risk for a sideloaded finance app requesting Notification Listener access.
- Source: <https://support.google.com/googleplay/android-developer/answer/9888170> — Permissions and APIs that Access Sensitive Information policy: requests must be necessary for current features/services promoted in the listing, requested in context, limited to consented purposes; **Special** permissions are classified as Restricted Permissions, with requirements to respect denial, avoid manipulation, and offer a reasonable alternative (e.g. manual entry). No Notification Listener-specific carve-out or explicit ban was found in this policy summary.
- Therefore: Play Store distribution is not assumed and remains undecided. If it is considered later, expect a policy/declaration justification and review; Task 5 should confirm the then-current policy from primary sources. This desk check does not decide the Play channel.

## 4. Proceed/adjust note for the spike

- **Proceed with Tasks 1–5 on the GitHub Releases APK channel.** No Play submission is required for the spike.
- Main distribution risk to measure: sideload trust — asking users to install an unverified APK and then grant "read all notifications" access. Task 1/4 should record the real permission dialog wording, Play Protect prompts, and testers' trust/comprehension.
- Task 1 must verify on device: service declaration and binding, filter-type metadata behavior, special-access settings intent and return flow, `deleteIntent` on swipe/Clear All, behavior after reboot, notification grouping, and OEM battery-killer behavior.
- Task 3 must implement the draft lifecycle without an in-app queue: private storage with short TTL, backup exclusion, draft-ID-only extras/deep link, cleanup on consume/ignore/dismiss/revoke/orphan cleanup.
- Task 5 keeps the Play Store channel decision open and builds on these findings.
