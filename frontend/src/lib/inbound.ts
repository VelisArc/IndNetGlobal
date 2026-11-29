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
  unit_purchase_cost?: number | string | null;
  landed_cost_per_unit?: number | string | null;
  effective_unit_cost?: number | string | null;
  returned_quantity?: number | string;
  returnable_quantity?: number | string;
  delivery_reference: string;
  notes: string;
  receiver_name: string;
  created_at: string;
  movement_id: string | null;
};
export type InboundReturnStatus =
  | "pending"
  | "approved"
  | "completed"
  | "cancelled";
export type InboundReturnReason =
  | "quality"
  | "damaged"
  | "wrong_item"
  | "expired"
  | "over_delivery"
  | "other";
export type InboundReturnDisposition = "replacement" | "credit" | "scrap";
export type InboundReturnRecoveryStatus =
  | "not_required"
  | "awaiting_supplier"
  | "acknowledged"
  | "in_replacement"
  | "credited"
  | "settled"
  | "disputed";
export type InboundLandedCostType =
  | "freight"
  | "customs_duty"
  | "insurance"
  | "handling"
  | "packaging"
  | "inspection"
  | "other";
export type InboundLandedCost = {
  id: string;
  plan_id: string;
  receipt_id: string;
  cost_type: InboundLandedCostType;
  description: string;
  amount: number | string;
  currency: string;
  allocated_unit_cost: number | string;
  creator_name: string;
  created_at: string;
};
export type InboundReturn = {
  id: string;
  plan_id: string;
  receipt_id: string;
  purchase_order_id: string | null;
  order_line_id: string | null;
  item_id: string;
  warehouse_id: string;
  lot_id: string | null;
  sku: string;
  item_name: string;
  unit: string | null;
  reference: string;
  quantity: number | string;
  reason: InboundReturnReason;
  disposition: InboundReturnDisposition;
  status: InboundReturnStatus;
  recovery_status?: InboundReturnRecoveryStatus;
  supplier_rma_number?: string | null;
  supplier_acknowledged_at?: string | null;
  supplier_reference_notes?: string;
  replacement_plan_id?: string | null;
  credit_note_invoice_id?: string | null;
  credit_amount?: number | string | null;
  credit_currency?: string | null;
  settler_name?: string | null;
  settled_at?: string | null;
  notes: string;
  resolution_notes: string;
  requested_by: string;
  requester_name: string;
  approver_name: string | null;
  completed_by: string | null;
  completer_name: string | null;
  cancelled_by: string | null;
  canceller_name: string | null;
  movement_id: string | null;
  version: number;
  created_at: string;
  approved_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
};
export const RETURN_STATUS_LABELS: Record<InboundReturnStatus, string> = {
  pending: "Pending approval",
  approved: "Approved",
  completed: "Completed",
  cancelled: "Cancelled",
};
export const RETURN_REASON_LABELS: Record<InboundReturnReason, string> = {
  quality: "Quality defect",
  damaged: "Damaged in transit",
  wrong_item: "Wrong item supplied",
  expired: "Expired / shelf-life",
  over_delivery: "Over-delivery",
  other: "Other",
};
export const RETURN_DISPOSITION_LABELS: Record<
  InboundReturnDisposition,
  string
> = {
  replacement: "Replacement expected",
  credit: "Supplier credit expected",
  scrap: "Scrap / write off",
};
export const RETURN_RECOVERY_LABELS: Record<
  InboundReturnRecoveryStatus,
  string
> = {
  not_required: "Not required",
  awaiting_supplier: "Awaiting supplier",
  acknowledged: "RMA acknowledged",
  in_replacement: "Replacement scheduled",
  credited: "Credit note issued",
  settled: "Settled",
  disputed: "Disputed",
};
export const LANDED_COST_TYPE_LABELS: Record<InboundLandedCostType, string> = {
  freight: "Freight / shipping",
  customs_duty: "Customs duty",
  insurance: "Transit insurance",
  handling: "Warehouse handling",
  packaging: "Packaging",
  inspection: "Quality inspection",
  other: "Other landed charge",
};
export const returnIsOpen = (row: InboundReturn) =>
  row.status === "pending" || row.status === "approved";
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
