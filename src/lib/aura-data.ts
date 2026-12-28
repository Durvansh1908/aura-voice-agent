import type { OrderRecord } from "./types";

/**
 * Exact Section 5 mock orders from the Datastraw Assessment Test.
 * Always clone via getInitialOrders() so "Reset demo data" restores cleanly.
 */
const INITIAL_ORDERS: readonly OrderRecord[] = [
  {
    orderId: "ORD-101",
    customer: "Priya Sharma",
    phoneLast4: "4321",
    item: "Vitamin C Serum (30ml)",
    valueInr: 699,
    paymentMode: "Prepaid",
    status: "Out for Delivery",
    notes: "BlueDart BD-982103. Expected by 6 PM today.",
  },
  {
    orderId: "ORD-102",
    customer: "Rahul Verma",
    phoneLast4: "8890",
    item: "Hydrating Sunscreen SPF 50",
    valueInr: 499,
    paymentMode: "Prepaid",
    status: "Delivered",
    notes: "Delhivery DL-441029. Delivered 14 days ago.",
  },
  {
    orderId: "ORD-103",
    customer: "Ananya Patel",
    phoneLast4: "1177",
    item: "Green Tea Face Wash + Toner",
    valueInr: 850,
    paymentMode: "COD",
    status: "Processing",
    notes: "Ordered 3 hours ago.",
  },
  {
    orderId: "ORD-104",
    customer: "Karan Mehta",
    phoneLast4: "5602",
    item: "Night Repair Cream",
    valueInr: 1250,
    paymentMode: "Prepaid",
    status: "Delivered",
    notes: "BlueDart BD-982377. Delivered 3 days ago.",
  },
  {
    orderId: "ORD-105",
    customer: "Sneha Iyer",
    phoneLast4: "7345",
    item: "Skincare Gift Box",
    valueInr: 2799,
    paymentMode: "Prepaid",
    status: "Shipped",
    notes: "Delhivery DL-441506. Expected in 2 days.",
  },
  {
    orderId: "ORD-106",
    customer: "Imran Khan",
    phoneLast4: "2468",
    item: "Rose Toner (glass bottle)",
    valueInr: 450,
    paymentMode: "COD",
    status: "Delivered",
    notes: "BlueDart BD-982410. Delivered yesterday.",
  },
];

export function getInitialOrders(): OrderRecord[] {
  return INITIAL_ORDERS.map((o) => ({ ...o }));
}

export const AURA_POLICIES_TEXT = `
Aura Skincare Official Brand Policies (THESE ALWAYS WIN — NO EXCEPTION):
1. Shipping: Free on orders of ₹499 and above. Below ₹499, shipping is ₹50. Delivery takes 3–5 business days.
2. Returns: Accepted within 7 days of delivery, ONLY for unopened, unused items in original packaging.
3. Damaged or defective items: Must be reported within 48 hours of delivery, with photos, for a replacement. Transfer to a human for damaged/defective items.
4. Cancellation: Allowed ONLY while the order status is "Processing". Once it is "Shipped" or "Out for Delivery", it CANNOT be cancelled, though the customer may refuse it at the door.
5. Cash on Delivery (COD): Available for orders up to ₹2,500. Cash or UPI at the door.
6. Discounts: You may mention an offer ONLY if the manager has explicitly added it in Custom Instructions. Never invent a discount.
7. Skin and health questions: You do NOT give medical advice. Politely suggest speaking to a doctor or dermatologist.
`.trim();
