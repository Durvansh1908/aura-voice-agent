import type { HandoffSummary, OrderRecord } from "./types";

/**
 * Gemini Live tool declarations (Feature 4).
 * Exact 3 tools required by the assignment.
 */
export const ARIA_TOOL_DECLARATIONS = [
  {
    type: "function",
    name: "get_order_details",
    description:
      "Look up an Aura Skincare order. Requires BOTH the order ID (e.g. ORD-103) AND the last 4 digits of the customer's phone number to verify identity. Never share order details unless verification succeeds.",
    parameters: {
      type: "object",
      properties: {
        order_id: {
          type: "string",
          description: "The order ID, e.g. ORD-101 or ORD-103.",
        },
        phone_last_4: {
          type: "string",
          description: "The last 4 digits of the phone number linked to the order.",
        },
      },
      required: ["order_id", "phone_last_4"],
    },
  },
  {
    type: "function",
    name: "cancel_order",
    description:
      "Cancel a verified order. ONLY call this AFTER: (1) verifying the customer via get_order_details, (2) repeating the exact order ID and item, and (3) receiving a clear 'yes' from the customer. Code enforces that only 'Processing' orders can be cancelled.",
    parameters: {
      type: "object",
      properties: {
        order_id: {
          type: "string",
          description: "The verified order ID to cancel, e.g. ORD-103.",
        },
        customer_confirmed: {
          type: "boolean",
          description:
            "Must be true only after the customer explicitly confirmed cancelling this specific order.",
        },
      },
      required: ["order_id", "customer_confirmed"],
    },
  },
  {
    type: "function",
    name: "transfer_to_human",
    description:
      "Simulate handing off the call to a human support specialist. Use when: (1) the product arrived damaged or defective, (2) the customer asks for a human/manager, or (3) the question is not covered by Aura Skincare policies.",
    parameters: {
      type: "object",
      properties: {
        customer_name: {
          type: "string",
          description: "Customer name if known, otherwise 'Guest Customer'.",
        },
        order_id: {
          type: "string",
          description: "Relevant order ID if known, otherwise empty string.",
        },
        reason: {
          type: "string",
          description:
            "Short reason for handoff, e.g. 'Damaged item', 'Requested human', or 'Policy not covered'.",
        },
        summary: {
          type: "string",
          description:
            "Concise summary of the conversation so the customer does not have to repeat themselves.",
        },
      },
      required: ["customer_name", "reason", "summary"],
    },
  },
] as const;

export interface ToolExecutionContext {
  orders: OrderRecord[];
  verifiedOrderIds: Set<string>;
  onOrdersChange: (next: OrderRecord[]) => void;
  onHandoff: (handoff: HandoffSummary) => void;
}

function normalizeOrderId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/\s+/g, "-");
}

function normalizePhoneLast4(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  return String(raw).replace(/\D/g, "").slice(-4);
}

/**
 * Execute Aria's tools with HARD rules enforced in code (never prompt-only!).
 */
export function executeAriaTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolExecutionContext,
): { result: Record<string, unknown>; isError: boolean } {
  if (name === "get_order_details") {
    const orderId = normalizeOrderId(args.order_id);
    const phoneLast4 = normalizePhoneLast4(args.phone_last_4);

    if (!orderId || !/^ORD-\d{3,}$/.test(orderId)) {
      return {
        isError: true,
        result: {
          ok: false,
          error: "INVALID_ORDER_ID",
          message:
            "Order ID is missing or invalid. Please ask the customer for the order ID in the format ORD-XXX.",
        },
      };
    }

    if (phoneLast4.length !== 4) {
      return {
        isError: true,
        result: {
          ok: false,
          error: "INVALID_PHONE_LAST_4",
          message:
            "Please ask the customer for the exact last 4 digits of their phone number before sharing any order details.",
        },
      };
    }

    const order = ctx.orders.find((o) => o.orderId === orderId);
    if (!order) {
      return {
        isError: true,
        result: {
          ok: false,
          error: "ORDER_NOT_FOUND",
          message: `No order found with ID ${orderId}. Ask the customer to double-check the order ID. Do not guess.`,
        },
      };
    }

    if (order.phoneLast4 !== phoneLast4) {
      return {
        isError: true,
        result: {
          ok: false,
          error: "VERIFICATION_FAILED",
          message:
            "The last 4 digits do not match this order. Do NOT share any customer or order details. Ask them to verify again.",
        },
      };
    }

    ctx.verifiedOrderIds.add(order.orderId);
    return {
      isError: false,
      result: {
        ok: true,
        verified: true,
        order: {
          order_id: order.orderId,
          customer: order.customer,
          item: order.item,
          value_inr: order.valueInr,
          payment_mode: order.paymentMode,
          status: order.status,
          notes: order.notes,
        },
      },
    };
  }

  if (name === "cancel_order") {
    const orderId = normalizeOrderId(args.order_id);
    const confirmed = args.customer_confirmed === true;

    if (!orderId) {
      return {
        isError: true,
        result: {
          ok: false,
          error: "INVALID_ORDER_ID",
          message: "Order ID is missing. Ask the customer which order to cancel.",
        },
      };
    }

    // Hard rule 1: Must be verified first
    if (!ctx.verifiedOrderIds.has(orderId)) {
      return {
        isError: true,
        result: {
          ok: false,
          error: "NOT_VERIFIED",
          message:
            "Refused in code: You must verify the customer with get_order_details (order ID + last 4 phone digits) BEFORE cancelling.",
        },
      };
    }

    // Hard rule 2: Must have explicit customer confirmation
    if (!confirmed) {
      return {
        isError: true,
        result: {
          ok: false,
          error: "CONFIRMATION_REQUIRED",
          message:
            "Refused in code: Repeat the exact order ID and ask the customer for a clear 'yes' before cancelling.",
        },
      };
    }

    const order = ctx.orders.find((o) => o.orderId === orderId);
    if (!order) {
      return {
        isError: true,
        result: {
          ok: false,
          error: "ORDER_NOT_FOUND",
          message: `Order ${orderId} was not found.`,
        },
      };
    }

    // Hard rule 3: Only "Processing" orders can be cancelled (enforced in code!)
    if (order.status === "Cancelled") {
      return {
        isError: true,
        result: {
          ok: false,
          error: "ALREADY_CANCELLED",
          message: `Order ${orderId} is already Cancelled.`,
        },
      };
    }

    if (order.status !== "Processing") {
      return {
        isError: true,
        result: {
          ok: false,
          error: "NOT_CANCELLABLE",
          current_status: order.status,
          message: `Refused in code: Order ${orderId} is currently '${order.status}', NOT 'Processing'. Only Processing orders can be cancelled. Inform the customer they may refuse delivery at the door if it is Shipped or Out for Delivery.`,
        },
      };
    }

    const updatedOrders = ctx.orders.map((o) =>
      o.orderId === orderId
        ? { ...o, status: "Cancelled" as const, notes: `${o.notes} Cancelled by customer via Aria.` }
        : o,
    );
    ctx.onOrdersChange(updatedOrders);

    return {
      isError: false,
      result: {
        ok: true,
        order_id: orderId,
        previous_status: "Processing",
        new_status: "Cancelled",
        message: `Order ${orderId} (${order.item}) has been successfully cancelled.`,
      },
    };
  }

  if (name === "transfer_to_human") {
    const customerName =
      typeof args.customer_name === "string" && args.customer_name.trim()
        ? args.customer_name.trim()
        : "Guest Customer";
    const orderId = normalizeOrderId(args.order_id) || null;
    const reason =
      typeof args.reason === "string" && args.reason.trim()
        ? args.reason.trim()
        : "Customer support escalation";
    const summary =
      typeof args.summary === "string" && args.summary.trim()
        ? args.summary.trim()
        : "Customer requested assistance from a human agent.";

    const handoff: HandoffSummary = {
      customerName,
      orderId,
      reason,
      summary,
      timestamp: new Date().toISOString(),
    };

    ctx.onHandoff(handoff);

    return {
      isError: false,
      result: {
        ok: true,
        handed_off: true,
        handoff,
        message:
          "Human handoff created and displayed to the support team. Warmly inform the customer that they are being connected and won't need to repeat themselves.",
      },
    };
  }

  return {
    isError: true,
    result: {
      ok: false,
      error: "UNKNOWN_TOOL",
      message: `Tool '${name}' does not exist.`,
    },
  };
}
