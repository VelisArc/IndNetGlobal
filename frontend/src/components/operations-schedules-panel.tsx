"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

type Frequency = "daily" | "weekly" | "monthly";
type Priority = "low" | "normal" | "high" | "critical";
type Member = { id: string; first_name: string; last_name: string };
type Schedule = {
  id: string; title: string; description: string; priority: Priority; assignee_id: string | null;
  frequency: Frequency; next_due_at: string; checklist: string[]; enabled: boolean; version: number;
  last_generated_at: string | null; last_error: string | null;
};
type ScheduleEvent = { id: string; kind: string; created_at: string; details: Record<string, unknown> | null };
type Page<T> = { items: T[]; total: number; page: number };
const endpoint = "/private/operations/schedules";
const field = "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm";
const localTime = (iso: string) => {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
function requestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function OperationsSchedulesPanel({ members, onClose }: { members: Member[]; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Page<Schedule>>({ items: [], total: 0, page: 1 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Schedule | "new" | null>(null);
  const [historyFor, setHistoryFor] = useState<Schedule | null>(null);
  const [history, setHistory] = useState<Page<ScheduleEvent> | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [form, setForm] = useState({ title: "", description: "", priority: "normal" as Priority,
    assignee_id: "", frequency: "weekly" as Frequency, due: "", checklist: "", enabled: true });
  const createId = useRef("");
  const load = useCallback(async () => {
    try { setResult(await apiGet<Page<Schedule>>(endpoint, { page })); setError(""); }
    catch (e) { setError(apiErrorMessage(e, "Could not load schedules")); }
  }, [page]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!historyFor) return;
    let live = true;
    setHistory(null);
    apiGet<Page<ScheduleEvent>>(`${endpoint}/${historyFor.id}/events`, { page: historyPage })
      .then(data => { if (live) setHistory(data); })
      .catch(e => { if (live) setError(apiErrorMessage(e, "Could not load schedule history")); });
    return () => { live = false; };
  }, [historyFor, historyPage]);

  function open(schedule: Schedule | "new") {
    const current = schedule === "new" ? null : schedule;
    setForm({ title: current?.title || "", description: current?.description || "", priority: current?.priority || "normal",
      assignee_id: current?.assignee_id || "", frequency: current?.frequency || "weekly",
      due: localTime(current?.next_due_at || new Date(Date.now() + 3600000).toISOString()),
      checklist: current?.checklist.join("\n") || "", enabled: current?.enabled ?? true });
    createId.current = requestId(); setError(""); setEditing(schedule);
  }
  async function save() {
    if (!editing || !form.due || !form.title.trim()) return;
    setBusy(true); setError("");
    try {
      const due = editing !== "new" && form.due === localTime(editing.next_due_at)
        ? editing.next_due_at : new Date(form.due).toISOString();
      const data = { title: form.title.trim(), description: form.description, priority: form.priority,
        assignee_id: form.assignee_id || null, frequency: form.frequency, next_due_at: due,
        checklist: form.checklist.split("\n").map(s => s.trim()).filter(Boolean) };
      if (editing === "new") await apiPost(endpoint, { ...data, client_request_id: createId.current });
      else await apiPut(`${endpoint}/${editing.id}`, { ...data, enabled: form.enabled, version: editing.version });
      setEditing(null); setPage(1); await load();
    } catch (e) { setError(apiErrorMessage(e, "Could not save schedule. Refresh the list if the response was lost.")); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-xl border border-border bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Recurring operations tasks</h2>
        <p className="text-sm text-text-muted">Schedules create tasks automatically. Recurrence follows UTC.</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void load()}>Refresh</Button>
        <Button onClick={() => open("new")}>New schedule</Button>
        <Button variant="outline" onClick={onClose}>Close</Button></div>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {!result.items.length && <p className="text-sm text-text-muted">No schedules on this page.</p>}
    {result.items.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
      <div><p className="font-semibold">{s.title} · {s.enabled ? "Active" : "Paused"}</p>
        <p className="text-sm text-text-muted">{s.frequency} · Next {new Date(s.next_due_at).toLocaleString()}
          {s.last_error ? ` · ${s.last_error.replaceAll("_", " ")}` : ""}</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => open(s)}>Edit / {s.enabled ? "Pause" : "Resume"}</Button>
        <Button variant="outline" onClick={() => { setError(""); setHistoryPage(1); setHistoryFor(s); }}>History</Button></div>
    </div>)}
    {result.total > 50 && <div className="flex items-center gap-3 text-sm">
      <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button><span>Page {page}</span>
      <button disabled={page * 50 >= result.total} onClick={() => setPage(p => p + 1)}>Next</button></div>}
    <Modal isOpen={!!editing} onClose={() => !busy && setEditing(null)} title={editing === "new" ? "New recurring schedule" : "Edit recurring schedule"}>
      <div className="space-y-3">
        <label className="block text-sm">Title<input className={field} maxLength={200} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label className="block text-sm">Description<textarea className={field} maxLength={10000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
        <label className="block text-sm">Priority<select className={field} value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value as Priority })}>
          {["low", "normal", "high", "critical"].map(v => <option key={v}>{v}</option>)}</select></label>
        <label className="block text-sm">Assignee<select className={field} value={form.assignee_id} onChange={e => setForm({ ...form, assignee_id: e.target.value })}>
          <option value="">Unassigned</option>{members.map(m => <option key={m.id} value={m.id}>{m.first_name} {m.last_name}</option>)}</select></label>
        <label className="block text-sm">Frequency<select className={field} value={form.frequency} onChange={e => setForm({ ...form, frequency: e.target.value as Frequency })}>
          {["daily", "weekly", "monthly"].map(v => <option key={v}>{v}</option>)}</select></label>
        <label className="block text-sm">Next occurrence (local time)<input type="datetime-local" className={field} value={form.due} onChange={e => setForm({ ...form, due: e.target.value })} /></label>
        <label className="block text-sm">Checklist, one item per line<textarea className={field} value={form.checklist} onChange={e => setForm({ ...form, checklist: e.target.value })} /></label>
        {editing !== "new" && <label className="flex gap-2 text-sm"><input type="checkbox" checked={form.enabled} onChange={e => setForm({ ...form, enabled: e.target.checked })} /> Active schedule</label>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Button disabled={busy || !form.title.trim() || !form.due} onClick={() => void save()}>Save schedule</Button>
      </div>
    </Modal>
    <Modal isOpen={!!historyFor} onClose={() => setHistoryFor(null)} title={`Schedule history · ${historyFor?.title || ""}`}>
      <div className="space-y-3">{!history && <p>Loading history…</p>}
        {history?.items.map(e => <div key={e.id} className="border-b border-border pb-2 text-sm"><p>{e.kind} · {new Date(e.created_at).toLocaleString()}</p>
          {typeof e.details?.task_id === "string" && <Link className="underline" href={`/workspace/operations?task=${encodeURIComponent(e.details.task_id)}`}>Open generated task</Link>}
          {e.details && <pre className="whitespace-pre-wrap break-all text-xs text-text-muted">{JSON.stringify(e.details, null, 2)}</pre>}</div>)}
        {history && history.total > 50 && <div className="flex gap-3"><button disabled={historyPage <= 1} onClick={() => setHistoryPage(p => p - 1)}>Previous</button>
          <span>Page {historyPage}</span><button disabled={historyPage * 50 >= history.total} onClick={() => setHistoryPage(p => p + 1)}>Next</button></div>}
      </div>
    </Modal>
  </section>;
}
