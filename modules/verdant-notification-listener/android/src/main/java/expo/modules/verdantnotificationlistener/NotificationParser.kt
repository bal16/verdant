package expo.modules.verdantnotificationlistener

internal data class ParseOk(
  val type: String,
  val amount: Long,
  val merchant: String,
  val transactionDate: Long,
  val templateId: String,
  val confidenceAmount: Double,
  val confidenceType: Double,
  val confidenceMerchant: Double,
  val confidenceDate: Double,
)

internal sealed class ParseResult {
  data class Ok(val value: ParseOk) : ParseResult()
  data class Reject(val reason: String) : ParseResult()
}

/**
 * Deterministic parser for the notification quick-insert prototype.
 *
 * Pure function of (pkg, title, text, postTime): no I/O, no logging, no clock.
 * Raw title/text must remain transient and never be stored/logged by callers.
 */
internal object NotificationParser {
  private data class AmountMatch(
    val value: Long,
    val fraction: Int,
    val hasDecimalSyntax: Boolean,
    val index: Int,
    val role: Role,
  )

  private enum class Role { PRIMARY, FEE, BALANCE, LIMIT }

  private data class MerchantCandidate(val name: String, val marker: String, val source: String)

  private val pipeFormat = Regex("""(?:^|\s)[A-Z0-9_]+\|[A-Z0-9_|]+""")
  private val abbreviatedAmount = Regex("""\b\d+\s*(?:rb|ribu|jt|juta|[kmKM])\b""")
  private val amountToken = Regex("""\b(?:Rp|IDR)\s*([0-9][0-9.,]*)""", RegexOption.IGNORE_CASE)
  private val feeContext = Regex("""\b(?:biaya(?:\s+admin)?|admin\s+fee|fee|biaya layanan|service charge)\b""", RegexOption.IGNORE_CASE)
  private val balanceContext = Regex("""\b(?:sisa saldo|available balance|new balance|saldo|balance|total(?!\s+debit)|sisa)\b""", RegexOption.IGNORE_CASE)
  private val deductionContext = Regex("""\b(?:terpotong|dipotong|potongan|debit)\b""", RegexOption.IGNORE_CASE)
  private val limitContext = Regex("""\b(?:batas|limit)\b""", RegexOption.IGNORE_CASE)
  private val incomeMarker = Regex("""\b(?:dana masuk|transfer masuk|uang masuk|money in|ke kamu|transfer dari|transfer from|masuk(?!\s+ke\s+saldo\b)|diterima|terima|refund|deposit|credit(?:ed)?|received?|kredit|incoming|penerimaan)\b""", RegexOption.IGNORE_CASE)
  private val expenseMarker = Regex("""\b(?:pembayaran|bayar|terbayar|dibayar|membayar|payment|paid|debit(?:ed)?|kirim|terkirim|terpotong|dipotong|keluar|pembelian|charges?|qris|purchase(?:d)?|spend|withdrawn|withdrawal|pengeluaran|belanja|outgoing|top[- ]?up|(?<!incoming\s)transfer\b(?!\s+(?:masuk|dari|from)))\b""", RegexOption.IGNORE_CASE)
  private val merchantMarker = Regex("""\b(?:di|ke|dari|kepada|untuk|at|from|to|for)\s+""", RegexOption.IGNORE_CASE)
  private val merchantStop = Regex("""\b(?:berhasil|gagal|diterima|diproses|dikirim|terbayar|terima kasih|telah|sudah|masuk|sukses|selesai|pada|dan|atau|dengan|untuk|yang|ke|dari|di|saldo|biaya|total|successful|succeeded|completed|processed|paid|credited|debited|received|was|were|has|have|on|in|at|from|to|for|including|termasuk|reference|ref|no|nomor)\b""", RegexOption.IGNORE_CASE)
  private val merchantPunct = Regex("""[.:;!?|(),\[\]]""")
  private val merchantTimeOrCurrency = Regex("""(?:\b\d{1,2}[/:]\d{1,2}|\b(?:Rp|IDR)\b)""", RegexOption.IGNORE_CASE)
  private val nonMerchantPhrases = setOf(
    "rekening anda", "rekening", "saldo", "your account", "account",
    "akun anda", "akun", "dompet anda", "wallet", "anda", "saya", "kamu",
  )

  private val negativeGuards = listOf(
    "otp" to Regex("""\b(?:otp|verification code|kode verifikasi|kode otentikasi|one[- ]time (?:code|password)|jangan bagikan kode|berlaku selama \d+ menit|valid for \d+ minutes)\b""", RegexOption.IGNORE_CASE),
    "login_security" to Regex("""\b(?:login|sign[- ]?in|security alert|notifikasi keamanan|peringatan keamanan|bukan (?:anda|you)|not you|reset your password|amankan akun|password|perangkat baru|new device|batas transfer harian|diubah)\b""", RegexOption.IGNORE_CASE),
    "promo" to Regex("""\b(?:promo|promosi|cashback|voucher|diskon|penawaran|offer|earn \d+%)\b""", RegexOption.IGNORE_CASE),
    "failed" to Regex("""\b(?:gagal|failed|failure|declined|rejected|tidak berhasil|unsuccessful|dibatalkan|cancell?ed|no funds were debited)\b""", RegexOption.IGNORE_CASE),
    "request_money" to Regex("""\b(?:permintaan uang|minta uang|payment request|money request|asks for|approve to pay|persetujuan anda|setujui)\b""", RegexOption.IGNORE_CASE),
    "bill_reminder" to Regex("""\b(?:pengingat tagihan|jatuh tempo|autodebit|autopay|scheduled|bill reminder|upcoming bill)\b""", RegexOption.IGNORE_CASE),
    "pending" to Regex("""\b(?:sedang diproses|masih dalam proses|dalam proses|dalam antrian|menunggu konfirmasi|menunggu persetujuan|pending|in progress|awaiting|tertunda|belum selesai)\b""", RegexOption.IGNORE_CASE),
    "balance_reminder" to Regex("""\b(?:saldo[^.!?]*saat ini|jaga saldo|saldo minimal|low balance|account balance|balance alert|balance reminder)\b""", RegexOption.IGNORE_CASE),
    "summary_or_group" to Regex("""\b(?:ringkasan|daily summary|total pengeluaran|total debits|total credits|notifikasi baru|buka aplikasi|ketuk untuk lihat|\d+\s+notifikasi|\d+\s+transactions?)\b""", RegexOption.IGNORE_CASE),
  )

  fun parse(pkg: String, title: String, text: String, postTime: Long): ParseResult {
    val safePkg = pkg.trim()
    if (safePkg.isEmpty()) return ParseResult.Reject("unsupported_format")
    if (postTime < 0L) return ParseResult.Reject("unsupported_format")
    val combined = "$title. $text".trim()
    if (combined.isEmpty()) return ParseResult.Reject("missing_amount")

    if (pipeFormat.containsMatchIn(combined) || abbreviatedAmount.containsMatchIn(combined)) {
      return ParseResult.Reject("unsupported_format")
    }

    for ((reason, pattern) in negativeGuards) {
      if (pattern.containsMatchIn(combined)) return ParseResult.Reject(reason)
    }

    val amounts = extractAmounts(combined)
    val primary = amounts.filter { it.role == Role.PRIMARY }
    if (primary.isEmpty()) {
      return ParseResult.Reject("missing_amount")
    }
    val distinctPrimary = primary.map { it.value to it.fraction }.distinct()
    if (distinctPrimary.size > 1) return ParseResult.Reject("ambiguous_amount")
    val amount = primary.first()
    if (amount.value <= 0L) return ParseResult.Reject("ambiguous_amount")
    if (amount.hasDecimalSyntax && amount.fraction != 0) return ParseResult.Reject("ambiguous_amount")

    val direction = detectDirection(title, text) ?: return ParseResult.Reject("missing_direction")
    val merchant = extractMerchant(title, text) ?: return ParseResult.Reject("missing_merchant")

    val templateId = buildTemplateId(safePkg, title, text, direction.type, merchant)
    val amountConfidence = if (amount.hasDecimalSyntax || primary.size > 1) 0.96 else 0.98
    val typeConfidence = if (direction.titleCue) 0.97 else 0.93
    val merchantConfidence = if (merchant.source == "title") 0.95 else 0.91

    return ParseResult.Ok(
      ParseOk(
        type = direction.type,
        amount = amount.value,
        merchant = merchant.name,
        transactionDate = postTime,
        templateId = templateId,
        confidenceAmount = amountConfidence,
        confidenceType = typeConfidence,
        confidenceMerchant = merchantConfidence,
        confidenceDate = 1.0,
      )
    )
  }

  private data class Direction(val type: String, val titleCue: Boolean)

  private fun detectDirection(title: String, text: String): Direction? {
    val inTitle = incomeMarker.findAll(title).count()
    val inBody = incomeMarker.findAll(text).count()
    val outTitle = expenseMarker.findAll(title).count()
    val outBody = expenseMarker.findAll(text).count()
    val inScore = inTitle * 2 + inBody
    val outScore = outTitle * 2 + outBody
    if (inScore == 0 && outScore == 0) return null
    if (inScore == outScore) return null
    return if (inScore > outScore) Direction("income", inTitle > 0) else Direction("expense", outTitle > 0)
  }

  private fun extractAmounts(combined: String): List<AmountMatch> {
    val out = mutableListOf<AmountMatch>()
    for (m in amountToken.findAll(combined)) {
      val literal = m.groupValues[1]
      val parsed = parseNumericLiteral(literal) ?: continue
      val index = m.range.first
      val prefixStart = (index - 60).coerceAtLeast(0)
      val prefix = combined.substring(prefixStart, index)
      val boundary = listOf('.', '!', '?').maxOf { p -> prefix.lastIndexOf(p) }
      val context = prefix.substring(boundary + 1).trim()
      val role = when {
        feeContext.containsMatchIn(context) -> Role.FEE
        deductionContext.containsMatchIn(context) -> Role.PRIMARY
        balanceContext.containsMatchIn(context) -> Role.BALANCE
        limitContext.containsMatchIn(context) -> Role.LIMIT
        else -> Role.PRIMARY
      }
      out.add(
        AmountMatch(
          value = parsed.first,
          fraction = parsed.second,
          hasDecimalSyntax = parsed.third,
          index = index,
          role = role,
        )
      )
    }
    return out
  }

  private fun parseNumericLiteral(literal: String): Triple<Long, Int, Boolean>? {
    val token = literal.trimEnd('.', ',')
    if (token.isEmpty()) return null
    val segments = token.split(Regex("([.,])"))
    if (segments.isEmpty()) return null
    // segments from split with capturing group: [lead, sep, group, sep, group, ...]
    val parts = Regex("([.,])").findAll(token).toList()
    if (parts.isEmpty()) {
      val v = token.toLongOrNull() ?: return null
      return Triple(v, 0, false)
    }
    val lead = token.substring(0, parts.first().range.first)
    if (!Regex("""^\d{1,3}$""").matches(lead) && !(parts.isEmpty() && Regex("""^\d+$""").matches(lead))) {
      // allow "12345" style? no, but lead can be up to 3 for grouped; if not grouped, first segment may be larger.
    }
    val groups = mutableListOf<Pair<String, String>>()
    var prev = 0
    for (p in parts) {
      // not used; easier manual parse
    }
    // Manual parse
    val seps = mutableListOf<String>()
    val nums = mutableListOf<String>()
    var current = StringBuilder()
    for (c in token) {
      if (c == '.' || c == ',') {
        if (current.isEmpty()) return null
        nums.add(current.toString())
        seps.add(c.toString())
        current = StringBuilder()
      } else if (c.isDigit()) {
        current.append(c)
      } else {
        return null
      }
    }
    if (current.isEmpty()) return null
    nums.add(current.toString())
    if (seps.isEmpty()) {
      val v = nums[0].toLongOrNull() ?: return null
      return Triple(v, 0, false)
    }
    if (nums.size != seps.size + 1) return null
    if (!Regex("""^\d{1,3}$""").matches(nums[0])) return null
    var valueText = nums[0]
    var fraction = 0
    var hasDecimalSyntax = false
    var thousandsSep: String? = null
    for (i in seps.indices) {
      val sep = seps[i]
      val digits = nums[i + 1]
      val isLast = i == seps.lastIndex
      if (isLast && digits.length == 2) {
        if (thousandsSep != null && sep == thousandsSep) return null
        fraction = digits.toIntOrNull() ?: return null
        hasDecimalSyntax = true
      } else if (digits.length == 3) {
        if (thousandsSep != null && sep != thousandsSep) return null
        thousandsSep = sep
        valueText += digits
      } else {
        return null
      }
    }
    val value = valueText.toLongOrNull() ?: return null
    return Triple(value, fraction, hasDecimalSyntax)
  }

  private fun extractMerchant(title: String, text: String): MerchantCandidate? {
    val titleCandidate = extractMerchantFromText(title, "title")
    if (titleCandidate != null) return titleCandidate
    val bodyCandidate = extractMerchantFromText(text, "body")
    if (bodyCandidate != null) return bodyCandidate
    // Sender-subject fallback for incoming transfers ("<NAME> telah mengirim
    // Rp... ke kamu"), where the counterparty is the grammatical subject.
    val sender = Regex("""^\s*([A-Za-z][A-Za-z .'-]{1,50}?)\s+telah\s+(?:mengirim|mentransfer)\b""", RegexOption.IGNORE_CASE).find(text)
    if (sender != null) {
      val name = sender.groupValues[1].trim().replace(Regex("""\s+"""), " ")
      val normalized = name.lowercase()
      if (name.length >= 2 && !Regex("""\d{8,}""").containsMatchIn(name) && normalized !in nonMerchantPhrases) {
        return MerchantCandidate(name = name, marker = "subject", source = "body")
      }
    }
    return null
  }

  private fun extractMerchantFromText(sourceText: String, source: String): MerchantCandidate? {
    for (m in merchantMarker.findAll(sourceText)) {
      val marker = m.value.trim().lowercase()
      val start = m.range.last + 1
      if (start >= sourceText.length) continue
      val rest = sourceText.substring(start)
      val name = trimMerchant(rest) ?: continue
      val normalized = name.trim().lowercase().replace(Regex("""\s+"""), " ")
      if (normalized.isEmpty()) continue
      if (normalized.firstOrNull()?.isDigit() == true) continue
      if (Regex("""\d{8,}""").containsMatchIn(normalized)) continue
      if (normalized in nonMerchantPhrases) continue
      if (normalized == "transfer" || normalized == "payment") continue
      return MerchantCandidate(name = name.trim(), marker = marker, source = source)
    }
    return null
  }

  private fun trimMerchant(raw: String): String? {
    var end = raw.length
    var i = 0
    while (i < raw.length) {
      val ch = raw[i]
      val tail = raw.substring(i)
      if (merchantPunct.containsMatchIn(ch.toString())) {
        end = i
        break
      }
      if (merchantTimeOrCurrency.containsMatchIn(tail.take(4)) && (tail.startsWith("Rp", true) || tail.startsWith("IDR", true) || ch.isDigit())) {
        // stop at currency/time markers
        val t = tail.takeWhile { !it.isWhitespace() }
        if (Regex("""^(?:Rp|IDR)\b""", RegexOption.IGNORE_CASE).containsMatchIn(t) || Regex("""^\d{1,2}[/:]\d{1,2}""").containsMatchIn(t)) {
          end = i
          break
        }
      }
      i++
    }
    val segment = raw.substring(0, end).trim().trimEnd('.', ',', '!', ':', ';')
    if (segment.isBlank()) return null
    val stopMatch = merchantStop.find(segment)
    val finalValue = (if (stopMatch != null) segment.substring(0, stopMatch.range.first) else segment).trim()
    if (finalValue.isBlank()) return null
    if (finalValue.length > 60) return null
    if (finalValue.all { !it.isLetterOrDigit() }) return null
    return finalValue
  }

  private fun buildTemplateId(pkg: String, title: String, text: String, type: String, merchant: MerchantCandidate): String {
    val family = when (pkg) {
      "id.spike.bankalpha" -> "bankalpha"
      "id.spike.bankbeta" -> "bankbeta"
      "id.spike.ewalletgamma" -> "ewalletgamma"
      "id.spike.ewalletdelta" -> "ewalletdelta"
      else -> pkg.substringAfterLast('.').ifEmpty { "unknown" }
    }
    val combined = "$title $text".lowercase()
    val lang = if (Regex("""\b(pembayaran|transfer|diterima|berhasil|saldo|rekening|ke|dari|di)\b""").containsMatchIn(combined) &&
      !Regex("""\b(payment|transfer|received|successful|balance|account|to|from|at)\b""").containsMatchIn(combined)
    ) "id" else if (Regex("""\b(payment|received|successful|account|balance|from|to|at)\b""").containsMatchIn(combined)) "en" else "mix"
    val style = if (title.isNotBlank() && text.length < 40) "short" else "formal"
    val channel = when {
      combined.contains("qris") -> "qris"
      combined.contains("transfer") -> "transfer"
      combined.contains("debit") || combined.contains("credit") -> "card"
      else -> "payment"
    }
    val direction = if (type == "income") "credit" else "debit"
    val marker = merchant.marker
    return "$family/$lang-$style-$channel/$direction:${merchant.source}-$marker"
  }
}
