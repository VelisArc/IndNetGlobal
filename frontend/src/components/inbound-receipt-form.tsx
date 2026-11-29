"use client";
import { useState } from "react";
import { InboundPlan, stockNumber } from "@/lib/inbound";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
export function InboundReceiptForm({
  plan,
  saving,
  onSave,
}: {
  plan: InboundPlan;
  saving: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const [accepted, setAccepted] = useState("");
  const [rejected, setRejected] = useState("0");
  const [reference, setReference] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [notes, setNotes] = useState("");
  const [trackLot, setTrackLot] = useState(false);
  const [lot, setLot] = useState("");
  const [batch, setBatch] = useState("");
  const [manufactured, setManufactured] = useState("");
  const [expiry, setExpiry] = useState("");
  const delivered = Number(accepted || 0) + Number(rejected || 0);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          version: plan.version,
          client_request_id: key,
          accepted_quantity: Number(accepted || 0),
          rejected_quantity: Number(rejected || 0),
          delivery_reference: reference.trim(),
          notes: notes.trim(),
          ...(unitCost.trim() !== "" && Number(unitCost) >= 0
            ? { unit_cost: Number(unitCost) }
            : {}),
          ...(trackLot
            ? {
                lot_number: lot.trim(),
                batch_number: batch.trim() || undefined,
                manufacturing_date: manufactured || undefined,
                expiry_date: expiry || undefined,
              }
            : {}),
        });
      }}
    >
      <p className="rounded-lg bg-slate-50 p-3 text-sm">
        <strong>{plan.sku}</strong> · {plan.item_name}
        <br />
        {stockNumber(plan.remaining_quantity)} {plan.unit || "units"} still
        outstanding.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Accepted quantity"
          type="number"
          min="0"
          max={plan.remaining_quantity}
          step={plan.order_line_id ? 1 : 0.0001}
          value={accepted}
          disabled={saving}
          onChange={(e) => setAccepted(e.target.value)}
        />
        <Input
          label="Rejected quantity"
          type="number"
          min="0"
          max={plan.remaining_quantity}
          step={plan.order_line_id ? 1 : 0.0001}
          value={rejected}
          disabled={saving}
          onChange={(e) => setRejected(e.target.value)}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={trackLot}
          disabled={saving || delivered <= 0}
          onChange={(e) => setTrackLot(e.target.checked)}
        />{" "}
        Record supplier lot / batch details
      </label>
      {trackLot && (
        <div className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
          <Input
            label="Supplier lot number"
            required
            maxLength={100}
            value={lot}
            disabled={saving}
            onChange={(e) => setLot(e.target.value)}
          />
          <Input
            label="Batch reference (optional)"
            maxLength={100}
            value={batch}
            disabled={saving}
            onChange={(e) => setBatch(e.target.value)}
          />
          <Input
            label="Manufacturing date (optional)"
            type="date"
            max={
              Number(accepted) > 0
                ? new Date().toISOString().slice(0, 10)
                : undefined
            }
            value={manufactured}
            disabled={saving}
            onChange={(e) => setManufactured(e.target.value)}
          />
          <Input
            label="Expiry date (optional)"
            type="date"
            min={
              Number(accepted) > 0
                ? manufactured > new Date().toISOString().slice(0, 10)
                  ? manufactured
                  : new Date().toISOString().slice(0, 10)
                : undefined
            }
            value={expiry}
            disabled={saving}
            onChange={(e) => setExpiry(e.target.value)}
          />
          <p className="text-xs text-text-muted sm:col-span-2">
            Accepted quantities create a linked inventory lot without a second
            stock increment. Rejection-only receipts preserve supplier lot
            details without adding inventory. Expired goods cannot be accepted.
            Separate receipts keep separate lot records.
          </p>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Packing slip / delivery reference"
          value={reference}
          maxLength={200}
          disabled={saving}
          onChange={(e) => setReference(e.target.value)}
        />
        <Input
          label={
            plan.order_line_id
              ? "Unit cost override (optional, defaults to PO)"
              : "Unit purchase cost (optional)"
          }
          type="number"
          min="0"
          step="0.0001"
          value={unitCost}
          disabled={saving}
          onChange={(e) => setUnitCost(e.target.value)}
        />
      </div>
      <label className="block text-sm font-medium">
        Quality / receiving notes
        {Number(rejected) > 0 ? " (required for rejections)" : ""}
        <textarea
          className="mt-1 min-h-24 w-full rounded-lg border border-border p-3 text-sm"
          maxLength={1000}
          minLength={Number(rejected) > 0 ? 3 : undefined}
          required={Number(rejected) > 0}
          value={notes}
          disabled={saving}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      {delivered > plan.remaining_quantity && (
        <p role="alert" className="text-sm text-red-600">
          Accepted plus rejected cannot exceed the outstanding quantity in one
          delivery.
        </p>
      )}
      <p className="text-xs text-text-muted">
        Accepted units increase on-hand stock and reduce incoming stock.
        Rejected units are not added to inventory and remain outstanding for
        replacement. A retry of this form uses the same receipt request id.
      </p>
      <Button
        type="submit"
        disabled={
          saving ||
          delivered <= 0 ||
          delivered > plan.remaining_quantity ||
          (Number(rejected) > 0 && notes.trim().length < 3) ||
          (trackLot && !lot.trim())
        }
      >
        {saving ? "Recording receipt…" : "Record physical receipt"}
      </Button>
    </form>
  );
}
