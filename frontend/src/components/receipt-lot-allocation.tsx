"use client";
import { useEffect, useRef, useState } from "react";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { INBOUND_API, InboundReceipt, ReceiptLotAllocation, stockNumber } from "@/lib/inbound";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ReceiptLotAllocationModal({ receipt, onClose, onSaved }: {
  receipt: InboundReceipt; onClose: () => void; onSaved: () => Promise<void>;
}) {
  const [history, setHistory] = useState<ReceiptLotAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revoke, setRevoke] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [form, setForm] = useState({ lot_number: "", batch_number: "", manufacturing_date: "", expiry_date: "", reason: "" });
  const request = useRef("");
  const active = history.find(a => !a.revoked_at);
  const endpoint = `${INBOUND_API}/receipts/${receipt.id}/lot-allocations`;
  useEffect(() => {
    let live = true;
    apiGet<ReceiptLotAllocation[]>(endpoint).then(rows => { if (live) setHistory(rows); })
      .catch(e => { if (live) setError(apiErrorMessage(e, "Could not load lot history")); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [endpoint]);
  function change(field: keyof typeof form, value: string) {
    setForm(f => ({ ...f, [field]: value })); request.current = "";
  }
  async function submit() {
    setBusy(true); setError("");
    try {
      if (revoke) {
        if (!active) throw new Error("Active allocation required");
        await apiPost(`${endpoint}/revoke`, { allocation_id: active.id, reason: form.reason.trim() });
      }
      else {
        request.current ||= crypto.randomUUID();
        await apiPost(endpoint, { ...form, manufacturing_date: form.manufacturing_date || undefined,
          expiry_date: form.expiry_date || undefined, batch_number: form.batch_number || undefined,
          client_request_id: request.current, physical_stock_confirmed: confirmed });
      }
      onClose(); await onSaved();
    } catch (e) { setError(apiErrorMessage(e, "Could not update lot allocation")); }
    finally { setBusy(false); }
  }
  const canSubmit = !loading && !busy && form.reason.trim().length >= 3 &&
    (revoke ? !!active : !active && !!form.lot_number.trim() && confirmed && !Number(receipt.returned_quantity || 0));
  return <Modal isOpen onClose={() => !busy && onClose()} title="Receipt lot allocation" size="lg">
    <div className="space-y-4">
      <p className="text-sm text-text-muted">Assign the full receipt to a lot using existing stock. On-hand quantity stays unchanged.</p>
      {loading && <p>Loading lot history…</p>}
      {history.map(a => <div key={a.id} className="border border-border p-3 text-sm">
        <p className="font-semibold">{a.lot?.lot_number || a.lot_id} · {a.revoked_at ? "Revoked" : "Active"}</p>
        <p>{stockNumber(a.quantity)} units · {a.reason}</p>
        {a.revoke_reason && <p>Revocation reason · {a.revoke_reason}</p>}
      </div>)}
      {active && !revoke && <Button variant="outline" onClick={() => { setRevoke(true); change("reason", ""); }}>Revoke allocation</Button>}
      {!loading && (!active || revoke) && <>
        {!revoke && <>
          <Input label="Lot number" maxLength={100} value={form.lot_number} onChange={e => change("lot_number", e.target.value)} />
          <Input label="Batch number" maxLength={100} value={form.batch_number} onChange={e => change("batch_number", e.target.value)} />
          <Input label="Manufacturing date" type="date" value={form.manufacturing_date} onChange={e => change("manufacturing_date", e.target.value)} />
          <Input label="Expiry date" type="date" value={form.expiry_date} onChange={e => change("expiry_date", e.target.value)} />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed}
            onChange={e => { setConfirmed(e.target.checked); request.current = ""; }} />
            I confirm all {stockNumber(receipt.accepted_quantity)} units from this receipt are physically present and belong to this lot.
          </label>
        </>}
        {revoke && <p className="text-sm">Revocation is allowed only when the lot quantity is unchanged and no active returns exist.</p>}
        <Input label={revoke ? "Revocation reason" : "Allocation reason"} maxLength={2000}
          value={form.reason} onChange={e => change("reason", e.target.value)} />
        <div className="flex gap-3">
          <Button disabled={!canSubmit} onClick={() => void submit()}>{busy ? "Saving…" : revoke ? "Confirm revocation" : "Assign lot"}</Button>
          {revoke && <Button variant="outline" onClick={() => { setRevoke(false); change("reason", ""); }}>Cancel</Button>}
        </div>
      </>}
      {!!error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  </Modal>;
}
