package expo.modules.verdantnotificationlistener

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class VerdantNotificationListenerService : NotificationListenerService() {

  override fun onListenerConnected() {
    super.onListenerConnected()
    SafeLog.i("listener_connected")
    // On connect/reconnect do not clear drafts blindly.
    DraftStore.cleanupExpired(applicationContext)
    // If access is not actually enabled, clear (defensive).
    DraftStore.clearIfRevoked(applicationContext)
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    val enabled = DraftStore.isListenerAccessEnabled(applicationContext)
    SafeLog.i("listener_disconnected enabled=$enabled")
    // Clear only when access was actually revoked/disabled.
    // Known limitation: this callback can race settings reads; module/status checks
    // also call clearIfRevoked() when disabled.
    if (!enabled) {
      val removed = DraftStore.clearAll(applicationContext)
      removed.forEach { OwnNotificationHelper.cancel(applicationContext, it.id) }
      SafeLog.i("listener_disconnected_revoked_cleared_drafts count=${removed.size}")
    } else {
      SafeLog.i("listener_disconnected_temporary_no_clear")
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val pkg = sbn.packageName ?: return

    // MANDATORY native allowlist filter before parse/log/store.
    if (!DraftStore.isAllowlisted(applicationContext, pkg)) {
      // Never log/store/parse non-allowlisted notification text.
      SafeLog.i("dropped_non_allowlisted pkg=$pkg")
      return
    }

    // Ignore own app notifications.
    if (pkg == applicationContext.packageName) return

    val notification = sbn.notification ?: return
    val extras = notification.extras
    val title = extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
    val text = extras?.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
    val bigText = extras?.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString().orEmpty()
    val body = when {
      bigText.isNotBlank() -> bigText
      text.isNotBlank() -> text
      else -> ""
    }

    val isGroupSummary = (notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0
    val groupKey = sbn.groupKey
    val key = sbn.key ?: "$pkg:${sbn.id}:${sbn.postTime}"

    val parsed = NotificationParser.parse(pkg = pkg, title = title, text = body, postTime = sbn.postTime)
    when (parsed) {
      is ParseResult.Reject -> {
        SafeLog.i(
          "parse_rejected pkg=$pkg reason=${parsed.reason} keyHash=${DraftStore.hash("notificationKey", pkg, key)}"
        )
        return
      }
      is ParseResult.Ok -> {
        val p = parsed.value
        val result = DraftStore.ingest(
          context = applicationContext,
          pkg = pkg,
          notificationKey = key,
          groupKey = groupKey,
          isGroupSummary = isGroupSummary,
          postTime = sbn.postTime,
          type = p.type,
          amount = p.amount,
          merchant = p.merchant,
          templateId = p.templateId,
        )
        when (result) {
          is IngestResult.Created -> {
            OwnNotificationHelper.postOrUpdate(applicationContext, result.draft, isUpdate = false)
            SafeLog.i("draft_created id=${result.draft.id} type=${result.draft.type} amount=${result.draft.amount} template=${result.draft.templateId}")
          }
          is IngestResult.Updated -> {
            OwnNotificationHelper.postOrUpdate(applicationContext, result.draft, isUpdate = true)
            SafeLog.i("draft_updated id=${result.draft.id} type=${result.draft.type} amount=${result.draft.amount} template=${result.draft.templateId}")
          }
          is IngestResult.Deduped -> {
            SafeLog.i("draft_deduped reason=${result.reason} id=${result.draft.id}")
          }
          is IngestResult.Ignored -> {
            SafeLog.i("draft_ignored reason=${result.reason}")
          }
        }
      }
    }
  }

  override fun onNotificationRemoved(sbn: StatusBarNotification?, rankingMap: RankingMap?, reason: Int) {
    if (sbn == null) return
    if (sbn.packageName != applicationContext.packageName) return
    val extras = sbn.notification?.extras
    val draftId = extras?.getString(OwnNotificationHelper.EXTRA_DRAFT_ID) ?: return
    // REASON_CLICK means user tapped the content intent; keep draft for prefill.
    if (reason == REASON_CLICK) {
      SafeLog.i("own_notification_clicked_keep_draft draftId=$draftId reason=$reason")
      return
    }
    // Ignore replacement/removal caused by our own repost/update.
    val activeIds = OwnNotificationHelper.activeOwnNotificationIds(applicationContext)
    val nid = OwnNotificationHelper.notificationIdForDraft(draftId)
    if (nid in activeIds) {
      SafeLog.i("own_notification_removed_but_still_active draftId=$draftId reason=$reason")
      return
    }
    val removed = DraftStore.removeById(applicationContext, draftId)
    if (removed != null) {
      SafeLog.i("own_notification_removed_draft_deleted draftId=$draftId reason=$reason")
    }
  }
}
