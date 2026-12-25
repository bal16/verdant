export type DraftType = "expense" | "income";

export type RejectReason =
  | "otp"
  | "login_security"
  | "promo"
  | "failed"
  | "pending"
  | "balance_reminder"
  | "bill_reminder"
  | "request_money"
  | "summary_or_group"
  | "missing_amount"
  | "ambiguous_amount"
  | "missing_direction"
  | "missing_merchant"
  | "unsupported_format";

export type FieldConfidence = {
  amount: number;
  type: number;
  merchant: number;
  date: number;
};

export type ParsedDraft = {
  ok: true;
  pkg: string;
  postTime: number;
  type: DraftType;
  amount: number;
  merchant: string;
  transactionDate: number;
  templateId: string;
  confidence: FieldConfidence;
};

export type ParseReject = {
  ok: false;
  reason: RejectReason;
};

export type ParseResult = ParsedDraft | ParseReject;

export type CorpusExpected =
  | { kind: "draft"; type: DraftType; amount: number; merchant: string }
  | { kind: "reject"; reason: RejectReason };

export type CorpusCase = {
  id: string;
  split: "positive" | "negative";
  templateFamily: string;
  pkg: string;
  title: string;
  text: string;
  postTime: number;
  expected: CorpusExpected;
  notes?: string;
};
