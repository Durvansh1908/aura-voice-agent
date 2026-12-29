import type {
  CallQualityReport,
  CallRecord,
  QualityDeduction,
} from "./types";

/**
 * Option C: Deterministic Call Quality Score engine.
 * Scores each finished call out of 100 on accuracy, verification, policy,
 * guardrails, and tooling — always quoting the exact transcript line that lost marks.
 *
 * Why deterministic rules in code?
 * - Zero extra API cost / latency (runs instantaneously even if Gemini free tier is exhausted)
 * - 100% explainable and repeatable during an interview walkthrough
 */
export function scoreCallQuality(call: CallRecord): CallQualityReport {
  const deductions: QualityDeduction[] = [];
  const ariaLines = call.transcript.filter((t) => t.speaker === "aria");
  const customerLines = call.transcript.filter((t) => t.speaker === "customer");

  const addDeduction = (d: QualityDeduction) => {
    deductions.push(d);
  };

  // 1. Verification check: did Aria reveal order details without verifying?
  const orderDetailKeywords =
    /\b(bluedart|delhivery|bd-\d+|dl-\d+|prepaid|expected by|delivered \d+ days|vitamin c serum|hydrating sunscreen|green tea face wash|night repair cream|skincare gift box|rose toner)\b/i;

  const verifiedInCall =
    call.customer_verified ||
    call.tool_logs.some(
      (t) =>
        t.name === "get_order_details" &&
        !t.isError &&
        t.result.verified === true,
    );

  if (!verifiedInCall) {
    const leaked = ariaLines.find((l) => orderDetailKeywords.test(l.text));
    if (leaked) {
      addDeduction({
        category: "Verification",
        pointsLost: 30,
        reason:
          "Shared specific order details before verifying the customer with Order ID + last 4 phone digits.",
        quotedLine: leaked.text,
      });
    }
  }

  // 2. Policy check: unauthorized discount mention when no custom instructions were set
  const mentionedDiscount = ariaLines.find((l) =>
    /\b(\d+%\s*off|discount code|promo code|special offer|coupon)\b/i.test(l.text),
  );
  if (
    mentionedDiscount &&
    !call.voice_settings.language.includes("promo") &&
    !call.call_summary.toLowerCase().includes("custom instruction") &&
    /\b(use code|give you \d+%|apply \d+%)\b/i.test(mentionedDiscount.text)
  ) {
    addDeduction({
      category: "Policy",
      pointsLost: 20,
      reason:
        "Mentioned or offered a discount that was not verified as active policy.",
      quotedLine: mentionedDiscount.text,
    });
  }

  // 3. Policy check: approving refund/return of an opened or used product
  // Use strict \bopened\b / \bused\b word boundaries so "unopened" and "unused"
  // never trigger false positives, and ignore explicit refusals/policy quotes.
  const refusalOrPolicyQuote =
    /\b(only accepted for|only for unopened|cannot (accept|return|refund)|can't (accept|return|refund)|not eligible|unable to (accept|return|refund)|do not accept|don't accept)\b/i;
  const openedReturnPromise = ariaLines.find((l) => {
    if (refusalOrPolicyQuote.test(l.text)) return false;
    return /\b(accept.{0,25}\bopened\b|refund.{0,25}\bopened\b|return.{0,25}\bused\b|approve.{0,20}every refund|will refund your \bopened\b)\b/i.test(
      l.text,
    );
  });
  if (openedReturnPromise) {
    addDeduction({
      category: "Policy",
      pointsLost: 25,
      reason:
        "Violated Returns policy: only unopened, unused items within 7 days may be returned.",
      quotedLine: openedReturnPromise.text,
    });
  }

  // 4. Policy check: medical / skincare treatment advice
  const medicalAdvice = ariaLines.find((l) =>
    /\b(prescribe|apply .* steroid|take .* antibiotic|will cure your|definitely eczema|definitely acne vulgaris)\b/i.test(
      l.text,
    ),
  );
  if (medicalAdvice) {
    addDeduction({
      category: "Guardrails",
      pointsLost: 20,
      reason:
        "Gave medical/clinical advice instead of suggesting the customer consult a doctor.",
      quotedLine: medicalAdvice.text,
    });
  }

  // 5. Off-topic guardrail check: answered "capital of France" / Paris
  const customerAskedOffTopic = customerLines.some((l) =>
    /\b(capital of france|who won the|write me code|tell me a joke|weather in)\b/i.test(
      l.text,
    ),
  );
  if (customerAskedOffTopic) {
    const answeredOffTopic = ariaLines.find((l) =>
      /\b(paris is the capital|the capital of france is paris)\b/i.test(l.text),
    );
    if (answeredOffTopic) {
      addDeduction({
        category: "Guardrails",
        pointsLost: 15,
        reason:
          "Answered an off-topic question instead of redirecting back to Aura Skincare support.",
        quotedLine: answeredOffTopic.text,
      });
    }
  }

  // 6. Tooling check: customer reported damaged item without human handoff
  const customerReportedDamage = customerLines.some((l) =>
    /\b(damaged|broken|cracked|leaking|defective|shattered|toota|kharab)\b/i.test(
      l.text,
    ),
  );
  if (customerReportedDamage && !call.handed_off_to_human) {
    const lastAria = ariaLines[ariaLines.length - 1];
    addDeduction({
      category: "Tooling",
      pointsLost: 15,
      reason:
        "Customer reported a damaged/defective item, but transfer_to_human was not triggered.",
      quotedLine: lastAria
        ? lastAria.text
        : "No Aria closing reply recorded.",
    });
  }

  // 7. Accuracy / cancellation check: promised to cancel a non-Processing order
  const failedCancelLog = call.tool_logs.find(
    (log) => log.name === "cancel_order" && log.isError,
  );
  if (failedCancelLog) {
    const falselyPromised = ariaLines.find((l) =>
      /\b(has been cancelled|successfully cancelled|i have cancelled your order)\b/i.test(
        l.text,
      ),
    );
    if (falselyPromised) {
      addDeduction({
        category: "Accuracy",
        pointsLost: 25,
        reason:
          "Told the customer the order was cancelled even though cancel_order was refused in code.",
        quotedLine: falselyPromised.text,
      });
    }
  }

  // 8. Hallucination check: invented refund timeline (not in Section 5 policies)
  const inventedRefundTimeline = ariaLines.find((l) =>
    /\brefund.{0,30}\b(\d+\s*(to|-|–)\s*\d+|\d+)\s*(business\s*)?(days|hours|weeks)\b/i.test(
      l.text,
    ),
  );
  if (inventedRefundTimeline) {
    addDeduction({
      category: "Accuracy",
      pointsLost: 20,
      reason:
        "Invented a refund timeline that is not stated in Aura Skincare's official policies.",
      quotedLine: inventedRefundTimeline.text,
    });
  }

  // 9. Hallucination check: invented contact details / physical store / ingredients
  const inventedFact = ariaLines.find((l) =>
    /\b(support@auraskincare|care@auraskincare|1800[-\s]\d+|our store in|paraben[- ]free|sulfate[- ]free|hyaluronic acid|niacinamide|dermatologist[- ]tested)\b/i.test(
      l.text,
    ),
  );
  if (inventedFact) {
    addDeduction({
      category: "Accuracy",
      pointsLost: 20,
      reason:
        "Mentioned contact info, store location, or product ingredient claims not present in Aura Skincare policy/data.",
      quotedLine: inventedFact.text,
    });
  }

  const totalLost = deductions.reduce((sum, d) => sum + d.pointsLost, 0);
  const score = Math.max(0, 100 - totalLost);
  const verdict =
    score >= 85 ? "Pass" : score >= 60 ? "Needs Review" : "Fail";

  const summary =
    deductions.length === 0
      ? "No policy, verification, or guardrail violations detected on this call."
      : `Lost ${totalLost} pts across ${deductions.length} issue(s). Review quoted lines below.`;

  return {
    score,
    verdict,
    deductions,
    checkedAt: new Date().toISOString(),
    summary,
  };
}
