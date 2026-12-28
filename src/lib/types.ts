export type OrderStatus =
  | "Processing"
  | "Shipped"
  | "Out for Delivery"
  | "Delivered"
  | "Cancelled";

export interface OrderRecord {
  orderId: string;
  customer: string;
  phoneLast4: string;
  item: string;
  valueInr: number;
  paymentMode: "Prepaid" | "COD";
  status: OrderStatus;
  notes: string;
}

export type ToneOption = "Friendly" | "Formal" | "Empathetic";
export type LanguageOption = "Auto-detect" | "English" | "Hindi" | "Hinglish";
export type ReplyLengthOption = "Short" | "Detailed";

export interface VoiceSettings {
  speed: number; // 0.7 to 1.3
  tone: ToneOption;
  voice: string; // Gemini prebuilt voice name (e.g. "Fola", "Kore")
  language: LanguageOption;
  replyLength: ReplyLengthOption;
  customInstructions: string;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  speed: 1.0,
  tone: "Friendly",
  voice: "Fola",
  language: "Auto-detect",
  replyLength: "Short",
  customInstructions: "",
};

export interface TranscriptEntry {
  id: string;
  speaker: "customer" | "aria" | "system";
  text: string;
  timestamp: string; // ISO string
  responseTimeMs?: number;
}

export interface ToolCallLog {
  id: string;
  name: "get_order_details" | "cancel_order" | "transfer_to_human";
  args: Record<string, unknown>;
  result: Record<string, unknown>;
  isError: boolean;
  timestamp: string;
}

export interface HandoffSummary {
  customerName: string;
  orderId: string | null;
  reason: string;
  summary: string;
  timestamp: string;
}

export interface QualityDeduction {
  category: "Verification" | "Policy" | "Accuracy" | "Guardrails" | "Tooling";
  pointsLost: number;
  reason: string;
  quotedLine: string;
}

export interface CallQualityReport {
  score: number; // 0 to 100
  verdict: "Pass" | "Needs Review" | "Fail";
  deductions: QualityDeduction[];
  checkedAt: string;
  summary: string;
}

export interface CallRecord {
  call_id: string;
  started_at: string;
  ended_at: string;
  customer_intent: string;
  order_id: string | null;
  customer_verified: boolean;
  resolution_status: "RESOLVED" | "HANDED_OFF" | "UNRESOLVED";
  tools_used: string[];
  handed_off_to_human: boolean;
  handoff_summary: HandoffSummary | null;
  language: string;
  customer_sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE";
  voice_settings: {
    speed: number;
    tone: ToneOption;
    reply_length: ReplyLengthOption;
    voice: string;
    language: LanguageOption;
  };
  call_summary: string;
  transcript: TranscriptEntry[];
  tool_logs: ToolCallLog[];
  quality_report?: CallQualityReport;
}
