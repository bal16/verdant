package expo.modules.verdantnotificationlistener

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build

internal object OwnNotificationHelper {
  const val CHANNEL_ID = "quick-insert-drafts-v1"
  private const val CHANNEL_NAME = "Transaction drafts"
  private const val CHANNEL_DESC = "Quiet reminders to review a detected transaction. No details are shown."

  const val ACTION_IGNORE = "dev.blly.verdant.quickinsert.action.IGNORE"
  const val ACTION_DISMISS = "dev.blly.verdant.quickinsert.action.DISMISS"
  const val EXTRA_DRAFT_ID = "draftId"

  // Generic copy only. No amount/merchant/raw text.
  private const val TITLE = "Transaction detected"
  private const val BODY = "Tap to review and fill the form. Nothing is saved automatically."

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val existing = nm.getNotificationChannel(CHANNEL_ID)
    if (existing != null) return
    val ch = NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_DEFAULT).apply {
      description = CHANNEL_DESC
      setSound(null, null)
      enableVibration(false)
      vibrationPattern = null
      lockscreenVisibility = Notification.VISIBILITY_SECRET
      setShowBadge(false)
    }
    nm.createNotificationChannel(ch)
  }

  fun notificationIdForDraft(draftId: String): Int {
    val h = DraftStore.hash("notificationId", draftId)
    val v = h.take(8).toLong(16).toInt()
    val positive = v and Int.MAX_VALUE
    return if (positive == 0) 1 else positive
  }

  fun requestCode(draftId: String, actionKey: String): Int {
    val h = DraftStore.hash("requestCode", draftId, actionKey)
    val v = h.take(8).toLong(16).toInt()
    val positive = v and Int.MAX_VALUE
    return if (positive == 0) 1 else positive
  }

  fun postOrUpdate(context: Context, draft: DraftRecord, isUpdate: Boolean) {
    ensureChannel(context)
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val notification = build(context, draft, isUpdate)
    nm.notify(notificationIdForDraft(draft.id), notification)
    SafeLog.i(
      "own_notification action=${if (isUpdate) "update" else "post"} draftId=${draft.id} notificationId=${notificationIdForDraft(draft.id)}"
    )
  }

  fun cancel(context: Context, draftId: String) {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.cancel(notificationIdForDraft(draftId))
    SafeLog.i("own_notification action=cancel draftId=$draftId notificationId=${notificationIdForDraft(draftId)}")
  }

  fun cancelNotificationId(context: Context, notificationId: Int) {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.cancel(notificationId)
  }

  fun activeOwnNotificationIds(context: Context): Set<Int> {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    return nm.activeNotifications
      .filter { it.packageName == context.packageName && it.notification.channelId == CHANNEL_ID }
      .map { it.id }
      .toSet()
  }

  private fun build(context: Context, draft: DraftRecord, isUpdate: Boolean): Notification {
    val contentIntent = contentPendingIntent(context, draft.id)
    val deleteIntent = deletePendingIntent(context, draft.id)
    val ignoreIntent = ignorePendingIntent(context, draft.id)
    val icon = if (context.applicationInfo.icon != 0) context.applicationInfo.icon else android.R.drawable.ic_dialog_info

    val publicBuilder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context)
    }
    val publicVersion = publicBuilder
      .setContentTitle(TITLE)
      .setContentText(BODY)
      .setSmallIcon(icon)
      .build()

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context)
    }

    return builder
      .setContentTitle(TITLE)
      .setContentText(BODY)
      .setSmallIcon(icon)
      .setContentIntent(contentIntent)
      .setDeleteIntent(deleteIntent)
      .setAutoCancel(true)
      .setOngoing(false)
      .setOnlyAlertOnce(isUpdate)
      .setVisibility(Notification.VISIBILITY_SECRET)
      .setPublicVersion(publicVersion)
      .setCategory(Notification.CATEGORY_REMINDER)
      .apply {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
          @Suppress("DEPRECATION")
          setPriority(Notification.PRIORITY_DEFAULT)
        }
      }
      .addAction(
        Notification.Action.Builder(
          android.R.drawable.ic_menu_close_clear_cancel,
          "Ignore",
          ignoreIntent
        ).build()
      )
      .apply {
        val b = android.os.Bundle()
        b.putString(EXTRA_DRAFT_ID, draft.id)
        setExtras(b)
      }
      .build()
  }

  private fun contentPendingIntent(context: Context, draftId: String): PendingIntent {
    val component = context.packageManager.getLaunchIntentForPackage(context.packageName)?.component
      ?: ComponentName(context.packageName, "dev.blly.verdant.MainActivity")
    val data = android.net.Uri.parse("verdant://add-transaction?draftId=${android.net.Uri.encode(draftId)}")
    val intent = Intent(Intent.ACTION_VIEW, data).apply {
      setComponent(component)
      putExtra(EXTRA_DRAFT_ID, draftId)
      // Explicit component only; deep link and extras carry only the draft ID.
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    return PendingIntent.getActivity(
      context,
      requestCode(draftId, "content"),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun deletePendingIntent(context: Context, draftId: String): PendingIntent {
    val intent = Intent(context, QuickInsertActionReceiver::class.java).apply {
      action = ACTION_DISMISS
      putExtra(EXTRA_DRAFT_ID, draftId)
    }
    return PendingIntent.getBroadcast(
      context,
      requestCode(draftId, "delete"),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun ignorePendingIntent(context: Context, draftId: String): PendingIntent {
    val intent = Intent(context, QuickInsertActionReceiver::class.java).apply {
      action = ACTION_IGNORE
      putExtra(EXTRA_DRAFT_ID, draftId)
    }
    return PendingIntent.getBroadcast(
      context,
      requestCode(draftId, "ignore"),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }
}
