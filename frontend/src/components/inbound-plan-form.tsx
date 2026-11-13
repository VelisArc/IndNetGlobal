"use client";
import { useEffect, useState } from "react";
import { apiErrorMessage, apiGet } from "@/lib/api";
import {
  INBOUND_API,
  InboundItem,
  InboundPlan,
  InboundPrefill,
  InboundWarehouse,
  Page,
  stockNumber,
} from "@/lib/inbound";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Po = {
  id: string;
  po_number: string;
  supplier_name: string;
  status: string;
};
type PoLine = {
  id: string;
  component_name: string;
  quantity: number;
  received_quantity: number | null;
  allocated_open_quantity: number;
  available_to_plan: number;
};
const style =
  "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm focus:outline-primary-500";

export function InboundPlanForm({
  plan,
  prefill,
  warehouses,
  saving,
  onSave,
}: {
  plan?: InboundPlan;
  prefill?: InboundPrefill | null;
  warehouses: InboundWarehouse[];
  saving: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [warehouse, setWarehouse] = useState(
    plan?.warehouse_id || prefill?.item.warehouse_id || "",
  );
  const [item, setItem] = useState<InboundItem | null>(prefill?.item || null);
  const [itemSearch, setItemSearch] = useState("");
  const [itemPage, setItemPage] = useState(1);
  const [items, setItems] = useState<Page<InboundItem> | null>(null);
  const [reference, setReference] = useState(plan?.reference || "");
  const [supplier, setSupplier] = useState(plan?.supplier_name || "");
  const [quantity, setQuantity] = useState(
    String(plan?.expected_quantity ?? prefill?.quantity ?? ""),
  );
  const [expected, setExpected] = useState(
    plan?.expected_date || new Date().toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState(plan?.notes || "");
  const [linked, setLinked] = useState(false);
  const [poSearch, setPoSearch] = useState("");
  const [poPage, setPoPage] = useState(1);
  const [orders, setOrders] = useState<Page<Po> | null>(null);
  const [selectedPo, setSelectedPo] = useState<Po | null>(null);
  const [poLines, setPoLines] = useState<PoLine[]>([]);
  const [lineId, setLineId] = useState("");
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (plan || !warehouse) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading("items");
      apiGet<Page<InboundItem>>(`${INBOUND_API}/items`, {
        warehouse_id: warehouse,
        q: itemSearch || undefined,
        page: itemPage,
      })
        .then((result) => {
          if (active) {
            setItems(result);
            setError("");
          }
        })
        .catch((e) => {
          if (active)
            setError(apiErrorMessage(e, "Could not load warehouse items"));
        })
        .finally(() => {
          if (active) setLoading("");
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [plan, warehouse, itemSearch, itemPage]);
  useEffect(() => {
    if (!linked || plan) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading("orders");
      apiGet<Page<Po>>(`${INBOUND_API}/purchase-orders`, {
        q: poSearch || undefined,
        page: poPage,
      })
        .then((result) => {
          if (active) {
            setOrders(result);
            setError("");
          }
        })
        .catch((e) => {
          if (active)
            setError(apiErrorMessage(e, "Could not load purchase orders"));
        })
        .finally(() => {
          if (active) setLoading("");
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [linked, plan, poSearch, poPage]);
  useEffect(() => {
    if (!selectedPo) return;
    let active = true;
    setLoading("lines");
    setLineId("");
    setPoLines([]);
    apiGet<PoLine[]>(`${INBOUND_API}/purchase-orders/${selectedPo.id}/lines`)
      .then((result) => {
        if (active) {
          setPoLines(result);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(apiErrorMessage(e, "Could not load PO lines"));
      })
      .finally(() => {
        if (active) setLoading("");
      });
    return () => {
      active = false;
    };
  }, [selectedPo]);
  const poLinked = !!plan?.purchase_order_id || linked;
  const selectedLine = poLines.find((line) => line.id === lineId);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          reference: reference.trim(),
          supplier_name: supplier.trim(),
          expected_quantity: Number(quantity),
          expected_date: expected,
          notes,
          ...(plan
            ? { version: plan.version }
            : {
                warehouse_id: warehouse,
                item_id: item?.id,
                ...(linked
                  ? { purchase_order_id: selectedPo?.id, order_line_id: lineId }
                  : {}),
              }),
        });
      }}
    >
      {plan ? (
        <p className="rounded-lg bg-slate-50 p-3 text-sm">
          <strong>{plan.sku}</strong> · {plan.item_name}
          <br />
          {plan.warehouse_name} · Accepted {stockNumber(plan.accepted_quantity)}{" "}
          {plan.unit || "units"}
          {plan.po_number && (
            <span className="block mt-1">Linked PO: {plan.po_number}</span>
          )}
        </p>
      ) : (
        <>
          <label className="block text-sm font-medium">
            Warehouse
            <select
              className={`${style} mt-1`}
              required
              value={warehouse}
              disabled={saving}
              onChange={(e) => {
                setWarehouse(e.target.value);
                setItem(null);
                setItems(null);
                setItemPage(1);
              }}
            >
              <option value="">Choose active warehouse</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </label>
          {warehouse && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Input
                label="Find inventory item"
                value={itemSearch}
                disabled={saving}
                onChange={(e) => {
                  setItemSearch(e.target.value);
                  setItemPage(1);
                }}
              />
              {item && (
                <p className="rounded bg-slate-50 p-2 text-xs">
                  Selected: {item.sku} · {item.name} ·{" "}
                  {item.unit_of_measure || "units"}{" "}
                  <button
                    type="button"
                    className="ml-2 underline"
                    disabled={saving}
                    onClick={() => setItem(null)}
                  >
                    Clear
                  </button>
                </p>
              )}
              {loading === "items" ? (
                <p role="status" className="text-sm">
                  Loading items…
                </p>
              ) : (
                <div className="max-h-40 space-y-1 overflow-auto">
                  {items?.items.map((row) => (
                    <label
                      key={row.id}
                      className="flex items-center gap-2 rounded p-1 text-sm"
                    >
                      <input
                        type="radio"
                        name="inbound-item"
                        checked={item?.id === row.id}
                        disabled={saving}
                        onChange={() => setItem(row)}
                      />
                      {row.sku} · {row.name}
                    </label>
                  ))}
                </div>
              )}
              <div className="flex justify-between text-xs text-text-muted">
                <span>{items?.total || 0} matching items</span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={saving || itemPage <= 1}
                    onClick={() => setItemPage((p) => p - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    {itemPage}/{Math.max(1, items?.pages || 0)}
                  </span>
                  <button
                    type="button"
                    disabled={saving || itemPage >= (items?.pages || 0)}
                    onClick={() => setItemPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={linked}
              disabled={saving}
              onChange={(e) => {
                setLinked(e.target.checked);
                setSelectedPo(null);
                setPoLines([]);
                setLineId("");
              }}
            />{" "}
            Allocate against an existing purchase-order line
          </label>
          {linked && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Input
                label="Find open PO"
                value={poSearch}
                disabled={saving}
                onChange={(e) => {
                  setPoSearch(e.target.value);
                  setPoPage(1);
                }}
              />
              <select
                className={style}
                aria-label="Purchase order"
                required
                disabled={saving}
                value={selectedPo?.id || ""}
                onChange={(e) => {
                  const po =
                    orders?.items.find((row) => row.id === e.target.value) ||
                    null;
                  setSelectedPo(po);
                  if (po) {
                    setSupplier(po.supplier_name || "");
                    setReference(po.po_number);
                  }
                }}
              >
                <option value="">
                  Choose acknowledged, in-transit or released PO
                </option>
                {selectedPo &&
                  !orders?.items.some((po) => po.id === selectedPo.id) && (
                    <option value={selectedPo.id}>
                      {selectedPo.po_number}
                    </option>
                  )}
                {orders?.items.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} · {po.supplier_name}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-3 text-xs">
                <button
                  type="button"
                  disabled={saving || poPage <= 1}
                  onClick={() => setPoPage((p) => p - 1)}
                >
                  Previous POs
                </button>
                <button
                  type="button"
                  disabled={saving || poPage >= (orders?.pages || 0)}
                  onClick={() => setPoPage((p) => p + 1)}
                >
                  Next POs
                </button>
              </div>
              {selectedPo && (
                <select
                  className={style}
                  aria-label="Purchase order line"
                  required
                  disabled={saving || loading === "lines"}
                  value={lineId}
                  onChange={(e) => {
                    setLineId(e.target.value);
                    const line = poLines.find(
                      (row) => row.id === e.target.value,
                    );
                    if (line) setQuantity(String(line.available_to_plan));
                  }}
                >
                  <option value="">Choose PO line</option>
                  {poLines.map((line) => (
                    <option
                      key={line.id}
                      value={line.id}
                      disabled={line.available_to_plan <= 0}
                    >
                      {line.component_name} · {line.available_to_plan}{" "}
                      unallocated units
                    </option>
                  ))}
                </select>
              )}
              <p className="text-xs text-amber-800">
                Map only equivalent inventory and PO units. Linked lines require
                whole units; the application does not guess SKU equivalence or
                perform unit conversion.
              </p>
            </div>
          )}
        </>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Delivery / supplier reference"
          value={reference}
          required
          maxLength={200}
          disabled={saving}
          onChange={(e) => setReference(e.target.value)}
        />
        <Input
          label="Supplier name"
          value={supplier}
          maxLength={300}
          disabled={saving}
          onChange={(e) => setSupplier(e.target.value)}
        />
        <Input
          label={`Expected quantity (${plan?.unit || item?.unit_of_measure || "units"})`}
          value={quantity}
          type="number"
          min={Math.max(
            poLinked ? 1 : 0.0001,
            Number(plan?.accepted_quantity || 0),
          )}
          max={selectedLine?.available_to_plan ?? 99999999.9999}
          step={poLinked ? 1 : 0.0001}
          required
          disabled={saving}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <Input
          label="Expected arrival date"
          type="date"
          value={expected}
          required
          disabled={saving}
          onChange={(e) => setExpected(e.target.value)}
        />
      </div>
      <label className="block text-sm font-medium">
        Receiving notes
        <textarea
          className={`${style} mt-1 min-h-20`}
          maxLength={4000}
          value={notes}
          disabled={saving}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <p className="text-xs text-text-muted">
        {plan
          ? "Changing expected quantity adjusts only the outstanding on-order balance. The item, warehouse and PO mapping stay fixed."
          : "Creating a plan increases recorded incoming stock. It does not place an order, send a supplier message or change on-hand stock."}
      </p>
      <Button
        type="submit"
        disabled={
          saving || (!plan && (!item || (linked && (!selectedPo || !lineId))))
        }
      >
        {saving
          ? "Saving…"
          : plan
            ? "Save incoming plan"
            : "Commit expected stock"}
      </Button>
    </form>
  );
}
