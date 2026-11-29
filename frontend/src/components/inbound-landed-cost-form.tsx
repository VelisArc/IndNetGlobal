"use client";
import { useState } from "react";
import {
  InboundLandedCostType,
  InboundReceipt,
  LANDED_COST_TYPE_LABELS,
  stockNumber,
} from "@/lib/inbound";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const field =
  "mt-1 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text focus:outline-primary-500";

export function InboundLandedCostForm({
  receipts,
  saving,
  onSave,
}: {
  receipts: InboundReceipt[];
  saving: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const acceptedReceipts = receipts.filter(
    (receipt) => Number(receipt.accepted_quantity || 0) > 0,
  );
  const [key] = useState(() => crypto.randomUUID());
  const [receiptId, setReceiptId] = useState(acceptedReceipts[0]?.id || "");
  const [costType, setCostType] = useState<InboundLandedCostType>("freight");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("INR");
  const selected = acceptedReceipts.find((r) => r.id === receiptId);
  const numericAmount = Number(amount || 0);
  const perUnitPreview =
    selected && numericAmount > 0
      ? numericAmount / Math.max(Number(selected.accepted_quantity), 0.0001)
      : 0;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!selected || numericAmount <= 0 || description.trim().length < 2)
          return;
        onSave({
          receipt_id: selected.id,
          cost_type: costType,
          description: description.trim(),
          amount: numericAmount,
          currency: currency.trim() || "INR",
          client_request_id: key,
        });
      }}
    >
      {!acceptedReceipts.length ? (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Record at least one receipt with accepted stock before allocating
          landed costs.
        </p>
      ) : (
        <>
          <label className="block text-sm font-medium">
            Target receipt
            <select
              className={field}
              value={receiptId}
              disabled={saving}
              onChange={(e) => setReceiptId(e.target.value)}
            >
              {acceptedReceipts.map((r) => (
                <option key={r.id} value={r.id}>
                  {new Date(r.created_at).toLocaleString()} ·{" "}
                  {stockNumber(r.accepted_quantity)} accepted
                  {r.delivery_reference ? ` · ${r.delivery_reference}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Cost category
              <select
                className={field}
                value={costType}
                disabled={saving}
                onChange={(e) =>
                  setCostType(e.target.value as InboundLandedCostType)
                }
              >
                {(
                  Object.keys(
                    LANDED_COST_TYPE_LABELS,
                  ) as InboundLandedCostType[]
                ).map((t) => (
                  <option key={t} value={t}>
                    {LANDED_COST_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Currency"
              maxLength={10}
              value={currency}
              disabled={saving}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            />
          </div>
          <Input
            label="Charge description"
            required
            minLength={2}
            maxLength={300}
            placeholder="e.g. Freight forwarder bill #FF-402"
            value={description}
            disabled={saving}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Input
            label="Total charge amount"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={amount}
            disabled={saving}
            onChange={(e) => setAmount(e.target.value)}
          />
          {perUnitPreview > 0 && (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-text-muted">
              Allocates{" "}
              <strong className="text-text">
                {currency} {perUnitPreview.toFixed(4)}
              </strong>{" "}
              per accepted unit and updates the inventory moving-average cost
              automatically.
            </p>
          )}
          <Button
            type="submit"
            disabled={
              saving ||
              !selected ||
              numericAmount <= 0 ||
              description.trim().length < 2
            }
          >
            {saving ? "Allocating…" : "Allocate landed cost"}
          </Button>
        </>
      )}
    </form>
  );
}
