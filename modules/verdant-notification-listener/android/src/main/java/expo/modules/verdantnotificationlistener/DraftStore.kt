package expo.modules.verdantnotificationlistener

import android.content.ComponentName
import android.content.Context
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject

internal data class DraftRecord(
  val id: String,
  val pkg: String,
  val postTime: Long,
  val type: String,
  val amount: Long,
  val merchant: String,
  val transactionDate: Long,
  val templateId: String,
  val notificationKeyHash: String,
  val groupKeyHash: String?,
  val dedupeHash: String,
  val createdAt: Long,
  val updatedAt: Long,
  val expiresAt: Long,
)

internal sealed class IngestResult {
  data class Created(val draft: DraftRecord) : IngestResult()
  data class Updated(val draft: DraftRecord) : IngestResult()
  data class Deduped(val draft: DraftRecord, val reason: String) : IngestResult()
  data class Ignored(val reason: String) : IngestResult()
}

internal object DraftStore {
  private const val PREFS = "verdant_quick_insert_drafts"
  private const val KEY_DRAFTS = "drafts_v1"
  private const val KEY_COUNTER = "notif_counter"
  private const val KEY_ALLOWLIST = "allowlist_v1"
  const val TTL_MS: Long = 15 * 60 * 1000
  const val REPOST_WINDOW_MS: Long = 10 * 1000

  @Synchronized
  fun getAllowlist(context: Context): List<String> {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_ALLOWLIST, null) ?: return emptyList()
    return try {
      val arr = JSONArray(raw)
      (0 until arr.length()).mapNotNull { i ->
        val v = arr.optString(i, "").trim()
        if (v.isEmpty()) null else v
      }.distinct()
    } catch (_: Throwable) {
      emptyList()
    }
  }

  @Synchronized
  fun setAllowlist(context: Context, packages: List<String>): List<String> {
    val cleaned = packages
      .map { it.trim() }
      .filter { it.isNotEmpty() }
      .distinct()
      .sorted()
    val arr = JSONArray()
    cleaned.forEach { arr.put(it) }
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_ALLOWLIST, arr.toString())
      .apply()
    return cleaned
  }

  fun isAllowlisted(context: Context, pkg: String): Boolean {
    val normalized = pkg.trim()
    if (normalized.isEmpty()) return false
    return getAllowlist(context).contains(normalized)
  }

  fun isListenerAccessEnabled(context: Context): Boolean {
    val cn = ComponentName(context, VerdantNotificationListenerService::class.java).flattenToString()
    val flat = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
      ?: return false
    return flat.split(":").any { it.equals(cn, ignoreCase = true) }
  }

  @Synchronized
  fun clearIfRevoked(context: Context): List<DraftRecord> {
    if (isListenerAccessEnabled(context)) return emptyList()
    val removed = clearAll(context)
    if (removed.isNotEmpty()) {
      SafeLog.i("listener_revoked_cleared_drafts count=${removed.size}")
    }
    return removed
  }

  @Synchronized
  fun ingest(
    context: Context,
    pkg: String,
    notificationKey: String,
    groupKey: String?,
    isGroupSummary: Boolean,
    postTime: Long,
    type: String,
    amount: Long,
    merchant: String,
    templateId: String,
    now: Long = System.currentTimeMillis(),
  ): IngestResult {
    if (!isAllowlisted(context, pkg)) return IngestResult.Ignored("not_allowlisted")
    if (type != "expense" && type != "income") return IngestResult.Ignored("invalid_type")
    if (amount <= 0L) return IngestResult.Ignored("invalid_amount")
    if (merchant.isBlank()) return IngestResult.Ignored("invalid_merchant")

    val keyHash = hash("notificationKey", pkg, notificationKey)
    val groupHash = groupKey?.takeIf { it.isNotBlank() }?.let { hash("group", pkg, it) }
    val dedupeHash = hash("dedupe", pkg, type, amount.toString(), normalizeMerchant(merchant))
    val drafts = load(context).toMutableList()

    val expiredIds = drafts.filter { it.expiresAt <= now }.map { it.id }.toSet()
    if (expiredIds.isNotEmpty()) drafts.removeAll { it.id in expiredIds }

    if (isGroupSummary) {
      val hasGroup = groupHash != null && drafts.any { it.groupKeyHash == groupHash && it.pkg == pkg }
      return if (hasGroup) {
        val rep = findGroupRepresentative(drafts, pkg, groupHash)
        if (rep != null) IngestResult.Deduped(rep, "group_summary") else IngestResult.Ignored("orphan_group_summary")
      } else {
        IngestResult.Ignored("orphan_group_summary")
      }
    }

    // Same notification key => update in place.
    val byKey = drafts.indexOfFirst { it.pkg == pkg && it.notificationKeyHash == keyHash }
    if (byKey >= 0) {
      val existing = drafts[byKey]
      val updated = existing.copy(
        postTime = postTime,
        type = type,
        amount = amount,
        merchant = merchant,
        transactionDate = postTime,
        templateId = templateId,
        groupKeyHash = groupHash ?: existing.groupKeyHash,
        dedupeHash = dedupeHash,
        updatedAt = now,
        expiresAt = now + TTL_MS,
      )
      drafts[byKey] = updated
      save(context, drafts)
      return IngestResult.Updated(updated)
    }

    // Group collapse: same package + groupKeyHash.
    // FIX: do NOT rewrite representative.notificationKeyHash. Rewriting it to the
    // new member's key hash loses the original representative key and allows a
    // re-delivered original member to create a duplicate draft.
    if (groupHash != null) {
      val byGroup = drafts.indexOfFirst { it.pkg == pkg && it.groupKeyHash == groupHash }
      if (byGroup >= 0) {
        val existing = drafts[byGroup]
        val updated = existing.copy(
          postTime = postTime,
          type = type,
          amount = amount,
          merchant = merchant,
          transactionDate = postTime,
          templateId = templateId,
          dedupeHash = dedupeHash,
          updatedAt = now,
          expiresAt = now + TTL_MS,
        )
        drafts[byGroup] = updated
        save(context, drafts)
        return IngestResult.Deduped(updated, "group_key")
      }
    }

    // Repost-window dedupe: same structured content within window.
    val recent = drafts.firstOrNull {
      it.pkg == pkg && it.dedupeHash == dedupeHash && (now - it.updatedAt) <= REPOST_WINDOW_MS
    }
    if (recent != null) {
      return IngestResult.Deduped(recent, "repost_window")
    }

    val draft = DraftRecord(
      id = newId(context, now),
      pkg = pkg,
      postTime = postTime,
      type = type,
      amount = amount,
      merchant = merchant,
      transactionDate = postTime,
      templateId = templateId,
      notificationKeyHash = keyHash,
      groupKeyHash = groupHash,
      dedupeHash = dedupeHash,
      createdAt = now,
      updatedAt = now,
      expiresAt = now + TTL_MS,
    )
    drafts.add(draft)
    save(context, drafts)
    return IngestResult.Created(draft)
  }

  @Synchronized
  fun get(context: Context, id: String, now: Long = System.currentTimeMillis()): DraftRecord? {
    val drafts = load(context)
    val d = drafts.firstOrNull { it.id == id } ?: return null
    if (d.expiresAt <= now) {
      removeById(context, id)
      return null
    }
    return d
  }

  @Synchronized
  fun listActive(context: Context, now: Long = System.currentTimeMillis()): List<DraftRecord> {
    val drafts = load(context)
    val active = drafts.filter { it.expiresAt > now }
    if (active.size != drafts.size) save(context, active)
    return active.sortedByDescending { it.updatedAt }
  }

  @Synchronized
  fun removeById(context: Context, id: String): DraftRecord? {
    val drafts = load(context).toMutableList()
    val idx = drafts.indexOfFirst { it.id == id }
    if (idx < 0) return null
    val removed = drafts.removeAt(idx)
    save(context, drafts)
    return removed
  }

  @Synchronized
  fun clearAll(context: Context): List<DraftRecord> {
    val drafts = load(context)
    save(context, emptyList())
    return drafts
  }

  @Synchronized
  fun cleanupExpired(context: Context, now: Long = System.currentTimeMillis()): List<DraftRecord> {
    val drafts = load(context)
    val (expired, active) = drafts.partition { it.expiresAt <= now }
    if (expired.isNotEmpty()) save(context, active)
    return expired
  }

  @Synchronized
  fun cleanupOrphans(
    context: Context,
    activeNotificationIds: Set<Int>,
    now: Long = System.currentTimeMillis(),
  ): List<DraftRecord> {
    // Opt-in only. Callers must NOT use this on app resume when a tap may have
    // auto-cancelled the own notification but the draft is still needed for prefill.
    val drafts = load(context)
    val (orphans, keep) = drafts.partition {
      it.expiresAt <= now || OwnNotificationHelper.notificationIdForDraft(it.id) !in activeNotificationIds
    }
    if (orphans.isNotEmpty()) save(context, keep)
    return orphans
  }

  private fun findGroupRepresentative(drafts: List<DraftRecord>, pkg: String, groupHash: String?): DraftRecord? {
    if (groupHash == null) return null
    return drafts.filter { it.pkg == pkg && it.groupKeyHash == groupHash }.maxByOrNull { it.updatedAt }
  }

  private fun newId(context: Context, now: Long): String {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val c = prefs.getLong(KEY_COUNTER, 0L) + 1L
    prefs.edit().putLong(KEY_COUNTER, c).apply()
    return "d-${now.toString(36)}-${c.toString(36)}"
  }

  private fun load(context: Context): List<DraftRecord> {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val stored = prefs.getString(KEY_DRAFTS, null) ?: return emptyList()
    return try {
      val raw = DraftCrypto.decrypt(stored)
      val arr = JSONArray(raw)
      (0 until arr.length()).mapNotNull { i ->
        val o = arr.optJSONObject(i) ?: return@mapNotNull null
        fromJson(o)
      }
    } catch (_: Throwable) {
      emptyList()
    }
  }

  private fun save(context: Context, drafts: List<DraftRecord>) {
    val arr = JSONArray()
    drafts.forEach { arr.put(toJson(it)) }
    val payload = try {
      DraftCrypto.encrypt(arr.toString())
    } catch (_: Throwable) {
      SafeLog.w("draft_store_encrypt_failed")
      return
    }
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_DRAFTS, payload)
      .apply()
  }

  private fun toJson(d: DraftRecord): JSONObject = JSONObject().apply {
    put("id", d.id)
    put("pkg", d.pkg)
    put("postTime", d.postTime)
    put("type", d.type)
    put("amount", d.amount)
    put("merchant", d.merchant)
    put("transactionDate", d.transactionDate)
    put("templateId", d.templateId)
    put("notificationKeyHash", d.notificationKeyHash)
    put("groupKeyHash", d.groupKeyHash)
    put("dedupeHash", d.dedupeHash)
    put("createdAt", d.createdAt)
    put("updatedAt", d.updatedAt)
    put("expiresAt", d.expiresAt)
  }

  private fun fromJson(o: JSONObject): DraftRecord? {
    return try {
      // Refuse raw/unsafe fields.
      if (o.has("title") || o.has("text") || o.has("raw") || o.has("notificationKey") || o.has("groupKey")) {
        return null
      }
      DraftRecord(
        id = o.getString("id"),
        pkg = o.getString("pkg"),
        postTime = o.getLong("postTime"),
        type = o.getString("type"),
        amount = o.getLong("amount"),
        merchant = o.getString("merchant"),
        transactionDate = o.getLong("transactionDate"),
        templateId = o.getString("templateId"),
        notificationKeyHash = o.getString("notificationKeyHash"),
        groupKeyHash = if (o.isNull("groupKeyHash")) null else o.getString("groupKeyHash"),
        dedupeHash = o.getString("dedupeHash"),
        createdAt = o.getLong("createdAt"),
        updatedAt = o.getLong("updatedAt"),
        expiresAt = o.getLong("expiresAt"),
      )
    } catch (_: Throwable) {
      null
    }
  }

  fun normalizeMerchant(merchant: String): String =
    merchant.trim().lowercase().replace(Regex("\\s+"), " ")

  fun hash(domain: String, vararg parts: String): String {
    fun fnv1a(input: String, seed: Int): Int {
      var h = seed
      for (c in input) {
        h = h xor c.code
        h *= 0x01000193
      }
      return h
    }

    val framed = buildString {
      append(domain.length).append(':').append(domain).append('|')
      parts.forEachIndexed { i, p ->
        if (i > 0) append('|')
        append(p.length).append(':').append(p)
      }
    }
    val first = fnv1a(framed, 0x811c9dc5.toInt())
    val second = fnv1a("${first.toUInt().toString(16)}|$framed", first xor 0x9e3779b9.toInt())
    return first.toUInt().toString(16).padStart(8, '0') + second.toUInt().toString(16).padStart(8, '0')
  }
}
