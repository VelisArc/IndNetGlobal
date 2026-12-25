"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  InboundPlan,
  InboundReceipt,
  InboundReturnType,
  RETURN_REASON_OPTIONS,
  ReturnReasonCategory,
  stockNumber,
} from "@/lib/inbound";

const selectClass =
  "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text focus:outline-primary-500";

function makeRequestId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function InboundReturnForm({
  plan,
  receipt,
  saving,
  onSave,
}: {
  plan: InboundPlan;
  receipt: InboundReceipt;
  saving: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const maxQty = Number(
    receipt.returnable_quantity ?? receipt.accepted_quantity ?? 0,
  );
  const [clientRequestId] = useState(() => makeRequestId());
  const [returnType, setReturnType] =
    useState<InboundReturnType>("supplier_return");
  const [quantity, setQuantity] = useState(
    maxQty > 0 ? String(Math.min(maxQty, maxQty)) : "",
  );
  const [reasonCategory, setReasonCategory] =
    useState<ReturnReasonCategory>("quality_failure");
  const [reasonNotes, setReasonNotes] = useState("");
  const [reopenCommitment, setReopenCommitment] = useState(false);
  const [expectedDate, setExpectedDate] = useState("");
  const [expectCredit, setExpectCredit] = useState(true);
  const [creditAmount, setCreditAmount] = useState("");
  const [creditCurrency, setCreditCurrency] = useState("INR");
  const [error, setError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0 || qty > maxQty) {
      setError(`Quantity must be between 0.0001 and ${stockNumber(maxQty)}`);
      return;
    }
    if (plan.order_line_id && !Number.isInteger(qty)) {
      setError("PO-linked returns require whole units.");
      return;
    }
    if (reasonNotes.trim().length < 3) {
      setError("Provide at least 3 characters explaining the return or reversal.");
      return;
    }
    const payload: Record<string, unknown> = {
      receipt_id: receipt.id,
      client_request_id: clientRequestId,
      returned_quantity: qty,
      return_type: returnType,
      reopen_commitment: reopenCommitment,
      reason_category: reasonCategory,
      reason_notes: reasonNotes.trim(),
      expect_credit: returnType === "supplier_return" ? expectCredit : false,
    };
    if (expectedDate) payload.expected_resolution_date = expectedDate;
    if (returnType === "supplier_return" && expectCredit && creditAmount) {
      const parsedAmount = Number(creditAmount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        setError("Credit claim amount must be a positive number.");
        return;
      }
      payload.credit_amount = Number(parsedAmount.toFixed(2));
      payload.credit_currency = creditCurrency.trim().toUpperCase() || "INR";
    }
    onSave(payload);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="rounded-lg border border-border bg-slate-50 p-3 text-xs text-text-muted">
        <p className="font-semibold text-text">
          {plan.sku} · {plan.item_name}
        </p>
        <p className="mt-1">
          Receipt accepted: {stockNumber(receipt.accepted_quantity)} · Returnable:{" "}
          <strong>{stockNumber(maxQty)}</strong> {plan.unit || "units"}
          {receipt.lot_details
            ? ` · Lot ${receipt.lot_details.lot_number}`
            : ""}
        </p>
        <p className="mt-1">
          Submitting deducts on-hand/available stock (never consuming reservations)
          and adjusts the linked lot and PO line atomically.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded bg-red-50 p-2.5 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-text">Workflow type</span>
          <select
            className={selectClass}
            value={returnType}
            disabled={saving}
            onChange={(e) => {
              const next = e.target.value as InboundReturnType;
              setReturnType(next);
              if (next === "receipt_reversal") {
                setReasonCategory("duplicate_receipt");
                setExpectCredit(false);
              }
            }}
          >
            <option value="supplier_return">Supplier return (RMA / RTV)</option>
            <option value="receipt_reversal">Receipt data reversal</option>
          </select>
        </label>

        <Input
          label={`Return quantity (max ${stockNumber(maxQty)})`}
          type="number"
          min={plan.order_line_id ? 1 : 0.0001}
          max={maxQty}
          step={plan.order_line_id ? "1" : "0.0001"}
          required
          disabled={saving}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-text">Reason category</span>
          <select
            className={selectClass}
            value={reasonCategory}
            disabled={saving}
            onChange={(e) =>
              setReasonCategory(e.target.value as ReturnReasonCategory)
            }
          >
            {RETURN_REASON_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <Input
          label="Expected resolution date"
          type="date"
          disabled={saving}
          value={expectedDate}
          onChange={(e) => setExpectedDate(e.target.value)}
        />
      </div>

      <Textarea
        label="Reason / inspection notes"
        required
        minLength={3}
        maxLength={2000}
        rows={3}
        disabled={saving}
        value={reasonNotes}
        onChange={(e) => setReasonNotes(e.target.value)}
        placeholder="Describe damage, defect counts, packing slip discrepancy, or reversal reason…"
      />

      <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={reopenCommitment}
          disabled={saving}
          onChange={(e) => setReopenCommitment(e.target.checked)}
        />
        <span>
          <strong className="block text-text">
            Reopen incoming commitment for replacement
          </strong>
          <span className="text-xs text-text-muted">
            Adds the returned quantity back to on-order stock and reopens the
            inbound plan so a replacement delivery can be received against it.
          </span>
        </span>
      </label>

      {returnType === "supplier_return" && (
        <div className="space-y-3 rounded-lg border border-border p-3">
          <label className="flex items-center gap-2 text-sm font-medium text-text">
            <input
              type="checkbox"
              checked={expectCredit}
              disabled={saving}
              onChange={(e) => setExpectCredit(e.target.checked)}
            />
            Expect supplier credit note / financial claim
          </label>
          {expectCredit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Estimated credit amount (optional)"
                type="number"
                min={0.01}
                step="0.01"
                disabled={saving}
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                placeholder="0.00"
              />
              <Input
                label="Currency"
                maxLength={3}
                disabled={saving}
                value={creditCurrency}
                onChange={(e) => setCreditCurrency(e.target.value.toUpperCase())}
              />
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="submit" variant="danger" isLoading={saving}>
          Record {returnType === "receipt_reversal" ? "reversal" : "supplier return"}
        </Button>
      </div>
    </form>
  );
}
