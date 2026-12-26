export const INBOUND_API = "/private/inbound";
export type InboundStatus = "expected" | "partial" | "received" | "cancelled";
export type InboundPlan = {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  item_id: string;
  sku: string;
  item_name: string;
  unit: string | null;
  reference: string;
  supplier_name: string;
  purchase_order_id: string | null;
  order_line_id: string | null;
  po_number: string | null;
  expected_quantity: number | string;
  accepted_quantity: number | string;
  rejected_quantity: number | string;
  remaining_quantity: number;
  expected_date: string;
  notes: string;
  status: InboundStatus;
  overdue: boolean;
  version: number;
  created_at: string;
  completed_at: string | null;
  cancellation_reason: string | null;
};
export type InboundReceipt = {
  lot_allocation?: ReceiptLotAllocation | null;
  lot_id: string | null;
  lot_details: {
    lot_number: string;
    batch_number: string | null;
    manufacturing_date: string | null;
    expiry_date: string | null;
  } | null;
  id: string;
  accepted_quantity: number | string;
  rejected_quantity: number | string;
  returned_quantity?: number;
  net_accepted_quantity?: number;
  returnable_quantity?: number;
  delivery_reference: string;
  notes: string;
  receiver_name: string;
  created_at: string;
  movement_id: string | null;
};
export type ReceiptLotAllocation = {
  id: string; receipt_id: string; lot_id: string; quantity: number | string; reason: string;
  created_at: string; revoked_at: string | null; revoke_reason: string | null;
  lot?: { lot_number: string; batch_number: string | null; manufacturing_date: string | null; expiry_date: string | null } | null;
};
export type InboundReturnStatus =
  | "requested"
  | "dispatched"
  | "acknowledged"
  | "credited"
  | "closed"
  | "cancelled"
  | "recovered";
export type InboundReturnType = "supplier_return" | "receipt_reversal";
export type ReturnReasonCategory =
  | "damaged"
  | "wrong_item"
  | "quality_failure"
  | "over_shipment"
  | "duplicate_receipt"
  | "expired"
  | "other";
export type ReturnCreditStatus =
  | "none"
  | "pending_claim"
  | "credited"
  | "waived";
export type InboundReturn = {
  id: string;
  return_number: string;
  plan_id: string;
  receipt_id: string;
  purchase_order_id: string | null;
  order_line_id: string | null;
  po_number: string | null;
  warehouse_id: string;
  warehouse_name: string;
  item_id: string;
  sku: string;
  item_name: string;
  unit: string | null;
  supplier_name: string;
  return_type: InboundReturnType;
  returned_quantity: number | string;
  recovered_quantity: number | string;
  reopen_commitment: boolean;
  reason_category: ReturnReasonCategory;
  reason_notes: string;
  status: InboundReturnStatus;
  carrier: string;
  tracking_reference: string;
  supplier_rma_reference: string;
  expected_resolution_date: string | null;
  dispatched_at: string | null;
  acknowledged_at: string | null;
  closed_at: string | null;
  cancellation_reason: string | null;
  credit_status: ReturnCreditStatus;
  credit_amount: number | string | null;
  credit_currency: string | null;
  credit_note_invoice_id: string | null;
  movement_id: string | null;
  lot_id: string | null;
  stock_reversed: boolean;
  requester_name: string;
  version: number;
  overdue: boolean;
  created_at: string;
};
export const RETURN_REASON_OPTIONS: Array<{
  value: ReturnReasonCategory;
  label: string;
}> = [
  { value: "quality_failure", label: "Quality failure" },
  { value: "damaged", label: "Damaged goods" },
  { value: "wrong_item", label: "Wrong item received" },
  { value: "over_shipment", label: "Over-shipment" },
  { value: "duplicate_receipt", label: "Duplicate receipt entry" },
  { value: "expired", label: "Expired / short shelf life" },
  { value: "other", label: "Other" },
];
export const returnIsOpen = (ret: InboundReturn) =>
  ["requested", "dispatched", "acknowledged"].includes(ret.status);
export type InboundItem = {
  id: string;
  warehouse_id: string;
  sku: string;
  name: string;
  unit_of_measure: string | null;
  quantity_on_order: number | string;
  quantity_available: number | string;
};
export type InboundWarehouse = { id: string; name: string; code: string };
export type InboundPrefill = { item: InboundItem; quantity: string };
export type Page<T> = {
  items: T[];
  total: number;
  pages: number;
  page: number;
};
export const inboundIsOpen = (plan: InboundPlan) =>
  plan.status === "expected" || plan.status === "partial";
export const stockNumber = (value: number | string | null | undefined) =>
  value == null
    ? "—"
    : Number(value).toLocaleString(undefined, { maximumFractionDigits: 4 });
