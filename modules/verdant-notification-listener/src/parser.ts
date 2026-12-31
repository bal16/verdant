/**
 * Deterministic notification-to-draft parser for the quick-insert spike.
 *
 * Pure function of (pkg, title, text, postTime): no ML, no network, no I/O,
 * no clock access, no logging, and no persistence. Raw notification strings
 * stay transient; nothing derived from them is written to disk or emitted.
 * See docs/research/notification-parser-findings.md for privacy controls.
 */
import type { DraftType, ParseResult, RejectReason } from "./types";

type AmountMatch = {
  value: number;
  fraction: number;
  hasDecimalSyntax: boolean;
  index: number;
  end: number;
  context: string;
  role: "primary" | "fee" | "balance" | "limit";
};

type MerchantCandidate = {
  name: string;
  marker: string;
  source: "title" | "body";
};

type DirectionEvidence = {
  type: DraftType | null;
  score: number;
  titleCue: boolean;
};

const reject = (reason: RejectReason): ParseResult => ({ ok: false, reason });

/**
 * Ordered negative guards. Each pattern targets a notification *intent*, not a
 * particular sender or message. Order matters: terminal states (OTP, security,
 * promo, failure) and non-transaction intents (request, bill, balance,
 * summary) are eliminated before any amount/direction/merchant extraction.
 */
const NEGATIVE_GUARDS: readonly { reason: RejectReason; pattern: RegExp }[] = [
  {
    reason: "otp",
    pattern:
      /\b(?:otp|verification code|kode verifikasi|kode otentikasi|one[- ]time (?:code|password)|jangan bagikan kode|berlaku selama \d+ menit|valid for \d+ minutes)\b/i,
  },
  {
    reason: "login_security",
    pattern:
      /\b(?:login|sign[- ]?in|security alert|notifikasi keamanan|peringatan keamanan|bukan (?:anda|you)|not you|reset your password|amankan akun|password|perangkat baru|new device|batas transfer harian|diubah)\b/i,
  },
  {
    reason: "promo",
    pattern: /\b(?:promo|promosi|cashback|voucher|diskon|penawaran|offer|earn \d+%)\b/i,
  },
  // Must precede success detection: "berhasil dibuat, namun ... GAGAL" is a failure.
  {
    reason: "failed",
    pattern:
      /\b(?:gagal|failed|failure|declined|rejected|tidak berhasil|unsuccessful|dibatalkan|cancell?ed|no funds were debited)\b/i,
  },
  // Money requests use "dari" for the requester and "menunggu persetujuan",
  // so they must be classified before the generic pending guard.
  {
    reason: "request_money",
    pattern:
      /\b(?:permintaan uang|minta uang|payment request|money request|asks for|approve to pay|persetujuan anda|setujui)\b/i,
  },
  // Bill/autopay reminders are scheduled future debits, not settled transactions.
  {
    reason: "bill_reminder",
    pattern:
      /\b(?:pengingat tagihan|jatuh tempo|autodebit|autopay|scheduled|bill reminder|upcoming bill)\b/i,
  },
  {
    reason: "pending",
    pattern:
      /\b(?:sedang diproses|masih dalam proses|dalam proses|dalam antrian|menunggu konfirmasi|menunggu persetujuan|pending|in progress|awaiting|tertunda|belum selesai)\b/i,
  },
  {
    reason: "balance_reminder",
    pattern:
      /\b(?:saldo[^.!?]*saat ini|jaga saldo|saldo minimal|low balance|account balance|balance alert|balance reminder)\b/i,
  },
  {
    reason: "summary_or_group",
    pattern:
      /\b(?:ringkasan|daily summary|total pengeluaran|total debits|total credits|notifikasi baru|buka aplikasi|ketuk untuk lihat|\d+\s+notifikasi|\d+\s+transactions?)\b/i,
  },
];

// Machine-delimited payloads and abbreviated amount units are outside the
// supported prose template grammar.
const PIPE_FORMAT = /(?:^|\s)[A-Z0-9_]+\|[A-Z0-9_|]+/;
const ABBREVIATED_AMOUNT = /\b\d+\s*(?:rb|ribu|jt|juta|[kmKM])\b/;

// Indonesian and English currency tokens, followed by the numeric literal.
// Group separators (dot or comma) are interpreted by group size below, so the
// same grammar covers Rp25.000, Rp 25.000,00, IDR 75,000.00 and IDR 1,250,000.
const AMOUNT_TOKEN = /\b(?:Rp|IDR)\s*([0-9][0-9.,]*)/gi;

// Context immediately preceding an amount (since the last sentence boundary)
// identifies non-primary amounts: fees, balances, totals, and limits.
const FEE_CONTEXT = /\b(?:biaya(?:\s+admin)?|admin\s+fee|fee|biaya layanan|service charge)\b/i;
const BALANCE_CONTEXT =
  /\b(?:sisa saldo|available balance|new balance|saldo|balance|total(?!\s+debit)|sisa)\b/i;
const LIMIT_CONTEXT = /\b(?:batas|limit)\b/i;
// A deduction verb in the amount clause (e.g. "Saldo terpotong Rp...") means the
// amount is the deducted transaction itself, not a balance statement.
const DEDUCTION_CONTEXT = /\b(?:terpotong|dipotong|potongan|debit)\b/i;

// Credit and debit direction evidence. "Transfer masuk/dari/from" is credit,
// not debit; "masuk ke saldo/rekening" is a destination phrase, not credit.
const INCOME_MARKER =
  /\b(?:dana masuk|transfer masuk|uang masuk|money in|ke kamu|transfer dari|transfer from|masuk(?!\s+ke\s+saldo\b)|diterima|terima|refund|deposit|credit(?:ed)?|received?|kredit|incoming|penerimaan)\b/gi;
const EXPENSE_MARKER =
  /\b(?:pembayaran|bayar|terbayar|dibayar|membayar|payment|paid|debit(?:ed)?|kirim|terkirim|terpotong|dipotong|keluar|pembelian|charges?|qris|purchase(?:d)?|spend|withdrawn|withdrawal|pengeluaran|belanja|outgoing|top[- ]?up|(?<!incoming\s)transfer\b(?!\s+(?:masuk|dari|from)))/gi;

const MERCHANT_MARKER = /\b(?:di|ke|dari|kepada|untuk|at|from|to|for)\s+/gi;

// Words that end a counterparty phrase in either language.
const MERCHANT_STOP =
  /\b(?:berhasil|gagal|diterima|diproses|dikirim|terbayar|terima kasih|telah|sudah|masuk|sukses|selesai|pada|dan|atau|dengan|untuk|yang|ke|dari|di|saldo|biaya|total|successful|succeeded|completed|processed|paid|credited|debited|received|was|were|has|have|on|in|at|from|to|for|including|termasuk|reference|ref|no|nomor)\b/;
const MERCHANT_PUNCTUATION = /[.:;!?|(),\[\]]/;
const MERCHANT_TIME_OR_CURRENCY = /(?:\b\d{1,2}[/:]\d{1,2}|\b(?:Rp|IDR)\b)/;

const NON_MERCHANT_PHRASES = new Set([
  "rekening anda",
  "rekening",
  "saldo",
  "your account",
  "account",
  "akun anda",
  "akun",
  "dompet anda",
  "wallet",
  "anda",
  "saya",
  "kamu",
]);

/**
 * Parse a currency literal into whole units plus a fractional part.
 * A final 2-digit group after a separator is the decimal fraction; 3-digit
 * groups are thousands separators (consistently dot or comma). Invalid
 * grouping yields null. This handles both Rp25.000,50 and IDR 75,000.00.
 */
function parseNumericLiteral(
  literal: string,
): { value: number; fraction: number; hasDecimalSyntax: boolean } | null {
  const token = literal.replace(/[.,]+$/, "");
  const segments = token.split(/([.,])/);
  if (segments.length % 2 === 0) {
    return null;
  }
  const leading = segments[0];
  const groups: { sep: string; digits: string }[] = [];
  for (let i = 1; i < segments.length; i += 2) {
    groups.push({ sep: segments[i], digits: segments[i + 1] });
  }
  if (groups.length === 0 && /^\d+$/.test(leading)) {
    return { value: Number(leading), fraction: 0, hasDecimalSyntax: false };
  }
  if (!/^\d{1,3}$/.test(leading)) {
    return null;
  }
  let valueText = leading;
  let fraction = 0;
  let hasDecimalSyntax = false;
  let thousandsSep: string | null = null;

  for (let i = 0; i < groups.length; i += 1) {
    const { sep, digits } = groups[i];
    const isLast = i === groups.length - 1;
    if (isLast && digits.length === 2) {
      if (thousandsSep !== null && sep === thousandsSep) {
        return null;
      }
      fraction = Number(digits);
      hasDecimalSyntax = true;
    } else if (digits.length === 3) {
      if (thousandsSep !== null && sep !== thousandsSep) {
        return null;
      }
      thousandsSep = sep;
      valueText += digits;
    } else {
      return null;
    }
  }
  return { value: Number(valueText), fraction, hasDecimalSyntax };
}

function extractAmounts(combined: string): { amounts: AmountMatch[]; malformed: boolean } {
  const amounts: AmountMatch[] = [];
  let malformed = false;
  for (const match of combined.matchAll(AMOUNT_TOKEN)) {
    const parsed = parseNumericLiteral(match[1]);
    if (!parsed) {
      malformed = true;
      continue;
    }
    const index = match.index ?? 0;
    const prefix = combined.slice(Math.max(0, index - 60), index);
    const boundary = Math.max(
      prefix.lastIndexOf("."),
      prefix.lastIndexOf("!"),
      prefix.lastIndexOf("?"),
    );
    const context = prefix.slice(boundary + 1).trim();
    const role: AmountMatch["role"] = FEE_CONTEXT.test(context)
      ? "fee"
      : DEDUCTION_CONTEXT.test(context)
        ? "primary"
        : BALANCE_CONTEXT.test(context)
          ? "balance"
          : LIMIT_CONTEXT.test(context)
            ? "limit"
            : "primary";
    amounts.push({
      value: parsed.value,
      fraction: parsed.fraction,
      hasDecimalSyntax: parsed.hasDecimalSyntax,
      index,
      end: index + match[0].length,
      context,
      role,
    });
  }
  return { amounts, malformed };
}

function scoreMarkers(
  title: string,
  text: string,
  pattern: RegExp,
): { score: number; titleCue: boolean } {
  let score = 0;
  let titleCue = false;
  for (const [segment, weight] of [
    [title, 2],
    [text, 1],
  ] as const) {
    const matches = segment.match(pattern);
    if (matches && matches.length > 0) {
      score += matches.length * weight;
      if (weight === 2) {
        titleCue = true;
      }
    }
  }
  return { score, titleCue };
}

function detectDirection(title: string, text: string): DirectionEvidence {
  const income = scoreMarkers(title, text, INCOME_MARKER);
  const expense = scoreMarkers(title, text, EXPENSE_MARKER);
  if (income.score > expense.score) {
    return { type: "income", score: income.score, titleCue: income.titleCue };
  }
  if (expense.score > income.score) {
    return { type: "expense", score: expense.score, titleCue: expense.titleCue };
  }
  return { type: null, score: 0, titleCue: false };
}

function cleanCandidate(raw: string): string {
  let end = raw.length;
  const punctuation = raw.search(MERCHANT_PUNCTUATION);
  if (punctuation !== -1) {
    end = Math.min(end, punctuation);
  }
  const stop = raw.slice(0, end).search(MERCHANT_STOP);
  if (stop !== -1) {
    end = Math.min(end, stop);
  }
  const currencyOrTime = raw.slice(0, end).search(MERCHANT_TIME_OR_CURRENCY);
  if (currencyOrTime !== -1) {
    end = Math.min(end, currencyOrTime);
  }
  return raw
    .slice(0, end)
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/g, "");
}

function extractMerchant(title: string, text: string): MerchantCandidate | null {
  for (const [segment, source] of [
    [title, "title"],
    [text, "body"],
  ] as const) {
    for (const match of segment.matchAll(MERCHANT_MARKER)) {
      const name = cleanCandidate(segment.slice(match.index + match[0].length));
      if (
        name.length < 2 ||
        /^\d/.test(name) ||
        /\d{8,}/.test(name) ||
        /\d{1,2}:\d{2}/.test(name) ||
        NON_MERCHANT_PHRASES.has(name.toLowerCase())
      ) {
        continue;
      }
      return { name, marker: match[0].trim().toLowerCase(), source };
    }
  }
  // Sender-subject fallback for incoming transfers ("<NAME> telah mengirim
  // Rp... ke kamu"), where the counterparty is the grammatical subject.
  const sender = text.match(
    /^\s*([A-Za-z][A-Za-z .'-]{1,50}?)\s+telah\s+(?:mengirim|mentransfer)\b/i,
  );
  if (sender) {
    const name = sender[1].replace(/\s+/g, " ").trim();
    if (name.length >= 2 && !/\d{8,}/.test(name) && !NON_MERCHANT_PHRASES.has(name.toLowerCase())) {
      return { name, marker: "subject", source: "body" };
    }
  }
  return null;
}

function classifyTemplate(
  pkg: string,
  combined: string,
  type: DraftType,
  merchant: MerchantCandidate,
): string {
  // Family tag comes only from the package namespace for grouping/reporting;
  // no parsing decision depends on pkg.
  const family = pkg.split(".").filter(Boolean).pop() ?? "unknown";
  const language =
    /\b(?:IDR|Payment|Transfer|Credit|Debit|Balance|received|completed|successful)\b/i.test(
      combined,
    )
      ? "en"
      : "id";
  const channel = /\bqris\b/i.test(combined)
    ? "qris"
    : /\bcard\b/i.test(combined)
      ? "card"
      : "transfer";
  const style = /\b(?:Bayar|Terima|Kirim|Masuk)\b/.test(combined) ? "short" : "formal";
  return `${family}/${language}-${style}-${channel}/${type}:${merchant.source}-${merchant.marker}`;
}

export function parseNotification(
  pkg: string,
  title: string,
  text: string,
  postTime: number,
): ParseResult {
  const combined = `${title}. ${text}`;

  if (PIPE_FORMAT.test(text) || ABBREVIATED_AMOUNT.test(combined)) {
    return reject("unsupported_format");
  }
  for (const guard of NEGATIVE_GUARDS) {
    if (guard.pattern.test(combined)) {
      return reject(guard.reason);
    }
  }

  const { amounts, malformed } = extractAmounts(combined);
  if (malformed) {
    return reject("unsupported_format");
  }
  const primaries = amounts.filter((a) => a.role === "primary");
  if (primaries.length === 0) {
    return reject("missing_amount");
  }
  // Identical amounts repeated in title+body (e.g. ShopeePay) are one amount.
  const distinctPrimaries = [
    ...new Map(primaries.map((a) => [`${a.value}/${a.fraction}`, a])).values(),
  ];
  if (distinctPrimaries.length > 1 || primaries.some((a) => a.fraction !== 0 || a.value <= 0)) {
    return reject("ambiguous_amount");
  }
  const primary = primaries[0];

  const direction = detectDirection(title, text);
  if (!direction.type) {
    return reject("missing_direction");
  }

  const merchant = extractMerchant(title, text);
  if (!merchant) {
    return reject("missing_merchant");
  }

  return {
    ok: true,
    pkg,
    postTime,
    type: direction.type,
    amount: primary.value,
    merchant: merchant.name,
    transactionDate: postTime,
    templateId: classifyTemplate(pkg, combined, direction.type, merchant),
    confidence: {
      amount: primary.hasDecimalSyntax ? 0.98 : 0.96,
      type: direction.titleCue || direction.score >= 2 ? 0.97 : 0.93,
      merchant: merchant.source === "body" ? 0.95 : 0.91,
      date: 1,
    },
  };
}
