package expo.modules.verdantnotificationlistener

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class QuickInsertActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    val draftId = intent.getStringExtra(OwnNotificationHelper.EXTRA_DRAFT_ID)
    when (action) {
      OwnNotificationHelper.ACTION_IGNORE,
      OwnNotificationHelper.ACTION_DISMISS -> {
        if (draftId.isNullOrBlank()) return
        val removed = DraftStore.removeById(context, draftId)
        OwnNotificationHelper.cancel(context, draftId)
        SafeLog.i("draft_removed_by_action action=$action draftId=$draftId existed=${removed != null}")
      }
      else -> {
        // Unknown action - ignore.
      }
    }
  }
}
