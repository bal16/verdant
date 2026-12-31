package expo.modules.verdantnotificationlistener

import android.Manifest
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import android.content.pm.PackageManager
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class VerdantNotificationListenerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("VerdantNotificationListener")

    Function("getListenerStatus") {
      val appContext = context
      // Re-check revocation on status reads to mitigate disconnect callback races.
      DraftStore.clearIfRevoked(appContext)
      DraftStore.cleanupExpired(appContext)
      val listenerEnabled = DraftStore.isListenerAccessEnabled(appContext)
      val postNotificationsGranted = isPostNotificationsGranted(appContext)
      return@Function mapOf(
        "listenerEnabled" to listenerEnabled,
        "postNotificationsGranted" to postNotificationsGranted,
        "packageName" to appContext.packageName,
      )
    }

    Function("getAllowlist") {
      return@Function DraftStore.getAllowlist(context)
    }

    Function("setAllowlist") { packages: List<String> ->
      val cleaned = validatePackages(packages)
      return@Function DraftStore.setAllowlist(context, cleaned)
    }

    Function("openListenerSettings") {
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      activity.startActivity(intent)
      return@Function null
    }

    AsyncFunction("requestPostNotificationsAsync") { promise: Promise ->
      if (Build.VERSION.SDK_INT < 33) {
        promise.resolve(true)
        return@AsyncFunction
      }
      Permissions.askForPermissionsWithPermissionsManager(
        appContext.permissions,
        promise,
        Manifest.permission.POST_NOTIFICATIONS,
      )
    }

    Function("getPendingDraftId") {
      val activity = appContext.currentActivity ?: return@Function null
      val value = activity.intent?.getStringExtra(OwnNotificationHelper.EXTRA_DRAFT_ID)
      if (value.isNullOrBlank()) return@Function null
      return@Function value
    }

    Function("clearPendingDraftIntent") {
      val activity = appContext.currentActivity ?: return@Function false
      activity.intent?.removeExtra(OwnNotificationHelper.EXTRA_DRAFT_ID)
      return@Function true
    }

    Function("getDraft") { draftId: String ->
      val id = draftId.trim()
      if (id.isEmpty()) return@Function null
      val draft = DraftStore.get(context, id) ?: return@Function null
      return@Function draftToMap(draft)
    }

    Function("listDrafts") {
      DraftStore.clearIfRevoked(context)
      val drafts = DraftStore.listActive(context)
      return@Function drafts.map { draftToMap(it) }
    }

    Function("consumeDraft") { draftId: String ->
      val id = draftId.trim()
      if (id.isEmpty()) return@Function null
      val draft = DraftStore.removeById(context, id) ?: return@Function null
      OwnNotificationHelper.cancel(context, id)
      return@Function draftToMap(draft)
    }

    Function("ignoreDraft") { draftId: String ->
      val id = draftId.trim()
      if (id.isEmpty()) return@Function false
      val removed = DraftStore.removeById(context, id)
      OwnNotificationHelper.cancel(context, id)
      return@Function removed != null
    }

    Function("dismissDraft") { draftId: String ->
      val id = draftId.trim()
      if (id.isEmpty()) return@Function false
      val removed = DraftStore.removeById(context, id)
      OwnNotificationHelper.cancel(context, id)
      return@Function removed != null
    }

    Function("clearAllDrafts") {
      val removed = DraftStore.clearAll(context)
      removed.forEach { OwnNotificationHelper.cancel(context, it.id) }
      return@Function removed.size
    }
  }

  private fun isPostNotificationsGranted(ctx: Context): Boolean {
    if (Build.VERSION.SDK_INT < 33) return true
    return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) ==
      PackageManager.PERMISSION_GRANTED
  }

  private fun validatePackages(packages: List<String>): List<String> {
    val cleaned = packages.map { it.trim() }.filter { it.isNotEmpty() }
    cleaned.forEach { pkg ->
      if (!PACKAGE_NAME_REGEX.matches(pkg)) {
        throw IllegalArgumentException("Invalid package name: $pkg")
      }
    }
    return cleaned.distinct()
  }

  private fun draftToMap(draft: DraftRecord): Map<String, Any?> {
    // Structured fields only. No raw title/text/notification key/group key.
    return mapOf(
      "id" to draft.id,
      "pkg" to draft.pkg,
      "postTime" to draft.postTime.toDouble(),
      "type" to draft.type,
      "amount" to draft.amount.toDouble(),
      "merchant" to draft.merchant,
      "transactionDate" to draft.transactionDate.toDouble(),
      "templateId" to draft.templateId,
      "notificationKeyHash" to draft.notificationKeyHash,
      "groupKeyHash" to draft.groupKeyHash,
      "dedupeHash" to draft.dedupeHash,
      "createdAt" to draft.createdAt.toDouble(),
      "updatedAt" to draft.updatedAt.toDouble(),
      "expiresAt" to draft.expiresAt.toDouble(),
    )
  }

  companion object {
    private val PACKAGE_NAME_REGEX = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+$")
  }
}
