"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inventoryRequestId } from "@/components/inventory-reservations";

type Lot = { id: string; lot_number: string; batch_number: string | null; quantity: number | string; expiry_date: string | null };
type Issue = { id: string; disposition?: "issue" | "disposal"; disposal_category?: string | null; lot_number: string; quantity: number | string; reference: string; reason: string;
  created_at: string; reversed_at: string | null; reversal_reason: string | null; reservation_reference: string | null };
type History = { items: Issue[]; total: number; page: number };
type Reservation = { id: string; reference: string; reference_type: string; quantity: number | string; released_quantity: number | string };
type Reservations = { reservations: Reservation[]; total: number };
type Trace = {
  lot: Lot; receipts: { id: string; delivery_reference: string; quantity: number | string }[]; receipt_count: number;
  allocations: { id: string; receipt_id: string; delivery_reference: string; revoked_at: string | null }[]; allocation_count: number;
  returns: { id: string; return_number: string; status: string; quantity: number | string }[]; return_count: number;
  issues: { id: string; disposition?: "issue" | "disposal"; disposal_category?: string | null; reference: string; quantity: number | string; reversed_at: string | null }[]; issue_count: number;
  transfers: { movement_id: string; reference: string; quantity: number | string; destination_lot_id: string | null }[]; transfer_count: number;
};
type TraceSection = "receipts" | "allocations" | "returns" | "issues" | "transfers";
const traceCount = { receipts: "receipt_count", allocations: "allocation_count", returns: "return_count",
  issues: "issue_count", transfers: "transfer_count" } as const;

export function InventoryLotIssues({ item, initialLotId, onClose, onChange }: {
  item: { id: string; name: string }; initialLotId?: string; onClose: () => void; onChange: () => void;
}) {
  const base = "/private/inventory/items/" + item.id;
  const [lots, setLots] = useState<Lot[]>([]);
  const [history, setHistory] = useState<History | null>(null);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ lot_id: "", reservation_id: "", quantity: "", reference: "", reason: "" });
  const [disposal, setDisposal] = useState(false);
  const [disposed, setDisposed] = useState(false);
  const [category, setCategory] = useState("");
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [reservationPage, setReservationPage] = useState(1);
  const [reservationTotal, setReservationTotal] = useState(0);
  const [reverseId, setReverseId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [traceId, setTraceId] = useState(initialLotId || "");
  const [trace, setTrace] = useState<Trace | null>(null);
  const [tracePages, setTracePages] = useState<Record<TraceSection, number>>({
    receipts: 1, allocations: 1, returns: 1, issues: 1, transfers: 1,
  });
  const request = useRef("");
  const load = useCallback(async () => {
    const [available, rows, ledger] = await Promise.all([
      apiGet<Lot[]>(base + "/lots"), apiGet<History>(base + "/lot-issues", { page }),
      apiGet<Reservations>(base + "/reservations", { page: 1 }),
    ]);
    setLots(available); setHistory(rows); setReservations(ledger.reservations);
    setReservationPage(1); setReservationTotal(ledger.total);
  }, [base, page]);
  useEffect(() => { void load().catch(e => setError(apiErrorMessage(e, "Could not load lot records"))); }, [load]);
  function change(field: keyof typeof form, value: string) {
    setForm(f => ({ ...f, [field]: value })); request.current = "";
  }
  async function moreReservations() {
    setBusy(true); setError("");
    try {
      const next = await apiGet<Reservations>(base + "/reservations", { page: reservationPage + 1 });
      setReservations(rows => [...rows, ...next.reservations]); setReservationPage(p => p + 1); setReservationTotal(next.total);
    } catch (e) { setError(apiErrorMessage(e, "Could not load reservations")); }
    finally { setBusy(false); }
  }
  async function issue(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      request.current ||= inventoryRequestId();
      await apiPost(base + (disposal ? "/lot-disposals" : "/lot-issues"), { ...form, reservation_id: disposal ? undefined : form.reservation_id || undefined,
        ...(disposal ? { physical_disposal_confirmed: disposed, disposal_category: category } : {}),
        quantity: Number(form.quantity), client_request_id: request.current });
      request.current = ""; setDisposed(false); setCategory(""); setForm({ lot_id: "", reservation_id: "", quantity: "", reference: "", reason: "" });
      await load(); onChange();
    } catch (err) { setError(apiErrorMessage(err, "Could not issue lot stock")); }
    finally { setBusy(false); }
  }
  async function reverse(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      await apiPost(base + "/lot-issues/" + reverseId + "/reverse", { reason: reverseReason, physical_stock_confirmed: confirmed });
      setReverseId(null); setReverseReason(""); setConfirmed(false); await load(); onChange();
    } catch (err) { setError(apiErrorMessage(err, "Could not reverse lot issue")); }
    finally { setBusy(false); }
  }
  async function loadTrace() {
    setBusy(true); setError(""); setTrace(null);
    try {
      setTrace(await apiGet<Trace>(base + "/lots/" + traceId + "/trace"));
      setTracePages({ receipts: 1, allocations: 1, returns: 1, issues: 1, transfers: 1 });
    }
    catch (err) { setError(apiErrorMessage(err, "Could not load lot trace")); }
    finally { setBusy(false); }
  }
  async function moreTrace(section: TraceSection) {
    setBusy(true); setError("");
    const page = tracePages[section] + 1;
    try {
      const next = await apiGet<{ items: Trace[TraceSection]; total: number }>(
        base + "/lots/" + traceId + "/trace/" + section, { page });
      setTrace(current => current ? { ...current, [section]: [...current[section], ...next.items],
        [traceCount[section]]: next.total } : current);
      setTracePages(current => ({ ...current, [section]: page }));
    } catch (err) { setError(apiErrorMessage(err, "Could not load more trace records")); }
    finally { setBusy(false); }
  }
  function traceMore(section: TraceSection) {
    return trace && tracePages[section] * 100 < trace[traceCount[section]] &&
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void moreTrace(section)}>
        Load more {section}
      </Button>;
  }
  const today = new Date().toISOString().slice(0, 10);
  const eligible = lots.filter(l => Number(l.quantity) > 0 && (disposal || !l.expiry_date || l.expiry_date.slice(0, 10) >= today))
    .sort((a, b) => (a.expiry_date || "9999").localeCompare(b.expiry_date || "9999"));
  return <Modal isOpen onClose={() => !busy && onClose()} title={"Lot issues · " + item.name} size="lg">
    <div className="space-y-5">
      <p className="text-sm text-text-muted">Issue stock or record physical disposal of unreserved stock. Lots are listed by earliest expiry first.</p>
      <form onSubmit={issue} className="space-y-3">
        <label className="block text-sm font-medium">Disposition
          <select className="mt-1 block w-full border border-border p-2" value={disposal ? "disposal" : "issue"}
            onChange={e => { setDisposal(e.target.value === "disposal"); setDisposed(false); setCategory(""); setForm(f => ({ ...f, lot_id: "", reservation_id: "" })); request.current = ""; }}>
            <option value="issue">Issue stock</option><option value="disposal">Physical disposal</option>
          </select>
        </label>
        <label className="block text-sm font-medium">Lot
          <select className="mt-1 block w-full border border-border p-2" required value={form.lot_id}
            onChange={e => change("lot_id", e.target.value)}>
            <option value="">Select an available lot</option>
            {eligible.map(l => <option key={l.id} value={l.id}>{l.lot_number} · {Number(l.quantity)} units{l.expiry_date ? " · " + l.expiry_date.slice(0, 10) : ""}</option>)}
          </select>
        </label>
        {!disposal && <label className="block text-sm font-medium">Reservation
          <select className="mt-1 block w-full border border-border p-2" value={form.reservation_id}
            onChange={e => change("reservation_id", e.target.value)}>
            <option value="">Use unreserved stock</option>
            {reservations.filter(r => Number(r.quantity) > Number(r.released_quantity)).map(r =>
              <option key={r.id} value={r.id}>{r.reference} · {r.reference_type} · {Math.round((Number(r.quantity) - Number(r.released_quantity)) * 10000) / 10000} remaining</option>)}
          </select>
        </label>}
        {!disposal && reservationPage * 25 < reservationTotal && <Button type="button" size="sm" variant="outline" disabled={busy}
          onClick={() => void moreReservations()}>Load more reservations</Button>}
        <Input label="Quantity" type="number" min="0.0001" step="0.0001" required value={form.quantity} onChange={e => change("quantity", e.target.value)} />
        <Input label={disposal ? "Disposal reference" : "Dispatch or issue reference"} maxLength={200} required value={form.reference} onChange={e => change("reference", e.target.value)} />
        <Input label={disposal ? "Disposal reason" : "Issue reason"} minLength={3} maxLength={2000} required value={form.reason} onChange={e => change("reason", e.target.value)} />
        {disposal && <label className="block text-sm font-medium">Disposal category
          <select required className="mt-1 block w-full border border-border p-2" value={category}
            onChange={e => { setCategory(e.target.value); request.current = ""; }}>
            <option value="">Select a category</option>
            {["expired", "damaged", "contaminated", "recalled", "other"].map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>}
        {disposal && <label className="flex gap-2 text-sm"><input type="checkbox" required checked={disposed} onChange={e => setDisposed(e.target.checked)} />Physical disposal confirmed</label>}
        <Button type="submit" disabled={busy || !form.lot_id || !form.reference.trim() || form.reason.trim().length < 3 || (disposal && (!disposed || !category))}>{disposal ? "Record disposal" : "Issue stock"}</Button>
      </form>
      <section className="space-y-2">
        <h3 className="font-semibold">Lot trace</h3>
        <div className="flex gap-2">
          <select className="min-w-0 flex-1 border border-border p-2 text-sm" value={traceId} disabled={busy}
            onChange={e => { setTraceId(e.target.value); setTrace(null); }}>
            <option value="">Select any lot</option>
            {lots.map(l => <option key={l.id} value={l.id}>{l.lot_number}</option>)}
          </select>
          <Button variant="outline" disabled={!traceId || busy} onClick={() => void loadTrace()}>Trace</Button>
        </div>
        {trace && <div className="space-y-2 border border-border p-3 text-sm">
          <p className="font-semibold">{trace.lot.lot_number} · {Number(trace.lot.quantity)} units on lot</p>
          <p>Original receipts ({trace.receipt_count})</p>
          {trace.receipts.map(r => <p key={r.id}>{r.delivery_reference || r.id} · {Number(r.quantity)} units</p>)}
          {traceMore("receipts")}
          <p>Receipt allocations ({trace.allocation_count})</p>
          {trace.allocations.map(a => <p key={a.id}>{a.delivery_reference || a.receipt_id} · {a.revoked_at ? "Revoked" : "Active"}</p>)}
          {traceMore("allocations")}
          <p>Supplier returns ({trace.return_count})</p>
          {trace.returns.map(r => <p key={r.id}>{r.return_number} · {Number(r.quantity)} units · {r.status}</p>)}
          {traceMore("returns")}
          <p>Outbound issues ({trace.issue_count})</p>
          {trace.issues.map(i => <p key={i.id}>{i.reference} · {Number(i.quantity)} units · {i.disposition === "disposal" ? "Disposed" : i.reversed_at ? "Reversed" : "Issued"}</p>)}
          {traceMore("issues")}
          <p>Warehouse transfers ({trace.transfer_count})</p>
          {trace.transfers.map(t => <p key={t.movement_id}>{t.reference || t.movement_id} · {Number(t.quantity)} units · {t.destination_lot_id ? "Received" : "In transit"}</p>)}
          {traceMore("transfers")}
        </div>}
      </section>
      <section className="space-y-3">
        <h3 className="font-semibold">Issue history</h3>
        {history && !history.items.length && <p className="text-sm">No lot issues recorded.</p>}
        {history?.items.map(i => <article key={i.id} className="border border-border p-3 text-sm">
          <p className="font-semibold">{i.disposition === "disposal" ? `Disposal (${i.disposal_category}) · ` : ""}{i.lot_number || 'Untracked stock'} · {Number(i.quantity)} units · {i.reference}</p>
          <p>{new Date(i.created_at).toLocaleString()} · {i.reason}</p>
          {i.reservation_reference && <p>Reservation · {i.reservation_reference}</p>}
          {i.disposition === "disposal" ? <p>Physical disposal recorded</p> : i.reversed_at ? <p>Reversed · {i.reversal_reason}</p> : reverseId === i.id ?
            <form className="mt-3 space-y-2" onSubmit={reverse}>
              <Input label="Reversal reason" minLength={3} maxLength={2000} required value={reverseReason} onChange={e => setReverseReason(e.target.value)} />
              <label className="flex gap-2"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />Physical stock returned</label>
              <div className="flex gap-2"><Button type="submit" disabled={busy || !confirmed || reverseReason.trim().length < 3}>Confirm reversal</Button>
                <Button type="button" variant="outline" onClick={() => setReverseId(null)}>Cancel</Button></div>
            </form> : <Button size="sm" variant="outline" onClick={() => { setReverseId(i.id); setReverseReason(""); setConfirmed(false); }}>Reverse issue</Button>}
        </article>)}
        {history && history.total > 25 && <div className="flex gap-3">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <span>Page {page}</span>
          <Button size="sm" variant="outline" disabled={page * 25 >= history.total} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>}
      </section>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  </Modal>;
}
