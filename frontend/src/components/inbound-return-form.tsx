"use client";
import { useMemo, useState } from "react";
import {
  InboundPlan,
  InboundReceipt,
  InboundReturnDisposition,
  InboundReturnReason,
  RETURN_DISPOSITION_LABELS,
  RETURN_REASON_LABELS,
  stockNumber,
} from "@/lib/inbound";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const field =
  "mt-1 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text focus:outline-primary-500";

export function InboundReturnForm({
  plan,
  receipts,
  saving,
  onSave,
}: {
  plan: InboundPlan;
  receipts: InboundReceipt[];
  saving: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const returnable = useMemo(
    () =>
      receipts.filter(
        (receipt) => Number(receipt.returnable_quantity || 0) > 0,
      ),
    [receipts],
  );
  const [receiptId, setReceiptId] = useState(returnable[0]?.id || "");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState<InboundReturnReason>("quality");
  const [disposition, setDisposition] =
    useState<InboundReturnDisposition>("replacement");
  const [notes, setNotes] = useState("");
  const selected = returnable.find((receipt) => receipt.id === receiptId);
  const maximum = Number(selected?.returnable_quantity || 0);
  const amount = Number(quantity || 0);
  const invalidQuantity =
    !Number.isFinite(amount) || amount <= 0 || amount > maximum;
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!selected || invalidQuantity) return;
        onSave({
          receipt_id: selected.id,
          client_request_id: key,
          quantity: amount,
          reason,
          disposition,
          notes: notes.trim(),
        });
      }}
    >
      <p className="rounded-lg bg-slate-50 p-3 text-sm">
        <strong>{plan.sku}</strong> · {plan.item_name}
        <br />
        Returns are claims against accepted stock. Inventory only moves when an
        approved return is completed; pending and approved claims reserve the
        returnable quantity on their receipt.
      </p>
      {!returnable.length ? (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          No receipt on this plan has returnable stock. Cancelled returns
          release their reserved quantity; completed returns have already left
          inventory.
        </p>
      ) : (
        <>
          <label className="block text-sm font-medium">
            Receipt
            <select
              className={field}
              value={receiptId}
              disabled={saving}
              onChange={(event) => {
                setReceiptId(event.target.value);
                setQuantity("");
              }}
            >
              {returnable.map((receipt) => (
                <option key={receipt.id} value={receipt.id}>
                  {new Date(receipt.created_at).toLocaleString()} ·{" "}
                  {stockNumber(receipt.returnable_quantity)} returnable
                  {receipt.lot_details?.lot_number
                    ? ` · Lot ${receipt.lot_details.lot_number}`
                    : ""}
                </option>
              ))}
            </select>
          </label>
          {selected && (
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-border p-3 text-xs">
              <div>
                <p className="text-text-muted">Accepted</p>
                <p className="mt-1 font-semibold">
                  {stockNumber(selected.accepted_quantity)}
                </p>
              </div>
              <div>
                <p className="text-text-muted">Committed to returns</p>
                <p className="mt-1 font-semibold">
                  {stockNumber(selected.returned_quantity)}
                </p>
              </div>
              <div>
                <p className="text-text-muted">Returnable</p>
                <p className="mt-1 font-semibold">
                  {stockNumber(selected.returnable_quantity)}
                </p>
              </div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Return quantity"
              type="number"
              min="0.0001"
              max={maximum || undefined}
              step={0.0001}
              value={quantity}
              disabled={saving}
              onChange={(event) => setQuantity(event.target.value)}
              error={
                quantity && invalidQuantity
                  ? `Enter a quantity up to ${stockNumber(maximum)}`
                  : undefined
              }
            />
            <label className="block text-sm font-medium">
              Reason
              <select
                className={field}
                value={reason}
                disabled={saving}
                onChange={(event) =>
                  setReason(event.target.value as InboundReturnReason)
                }
              >
                {(
                  Object.keys(RETURN_REASON_LABELS) as InboundReturnReason[]
                ).map((value) => (
                  <option key={value} value={value}>
                    {RETURN_REASON_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium">
            Supplier disposition
            <select
              className={field}
              value={disposition}
              disabled={saving}
              onChange={(event) =>
                setDisposition(
                  event.target.value as InboundReturnDisposition,
                )
              }
            >
              {(
                Object.keys(
                  RETURN_DISPOSITION_LABELS,
                ) as InboundReturnDisposition[]
              ).map((value) => (
                <option key={value} value={value}>
                  {RETURN_DISPOSITION_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Inspection / return notes
            <textarea
              className="mt-1 min-h-24 w-full rounded-lg border border-border p-3 text-sm"
              maxLength={2000}
              minLength={3}
              required
              value={notes}
              disabled={saving}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Describe the defect, packing slip reference and agreed remedy…"
            />
          </label>
          <p className="text-xs text-text-muted">
            A different workspace member must approve the claim. Completing the
            return creates an outbound stock movement, reduces the linked lot
            when one exists, and opens a supplier recovery task for replacement
            or credit dispositions. Stock reserved for orders is protected.
          </p>
          <Button
            type="submit"
            disabled={saving || !selected || invalidQuantity || notes.trim().length < 3}
          >
            {saving ? "Requesting return…" : "Request supplier return"}
          </Button>
        </>
      )}
    </form>
  );
}
