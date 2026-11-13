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
  delivery_reference: string;
  notes: string;
  receiver_name: string;
  created_at: string;
  movement_id: string | null;
};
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
