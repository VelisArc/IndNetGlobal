"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  FileSignature,
  GitBranch,
  Plus,
  RefreshCw,
  Scale,
  XCircle,
} from "@/components/icons/lucide-fallback";
import { decisionApi, DecisionRecord, DecisionDetail } from "@/lib/governance-intelligence-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Toaster, toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea as TextareaField } from "@/components/ui/textarea";

const CATEGORIES = ["strategic", "technical", "financial", "operational", "product", "compliance"];
const STATUSES = ["proposed", "under_review", "approved", "rejected", "superseded", "archived"];

const STATUS_BADGE: Record<string, string> = {
  proposed: "secondary",
  under_review: "warning",
  approved: "success",
  rejected: "destructive",
  superseded: "muted",
  archived: "muted",
};

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  proposed: ["under_review", "approved", "rejected", "archived"],
  under_review: ["approved", "rejected", "proposed", "archived"],
  approved: ["superseded", "archived"],
  rejected: ["archived"],
  superseded: ["archived"],
  archived: [],
};

type OptionDraft = {
  title: string;
  benefit_score: number;
  cost_score: number;
  risk_score: number;
  pros?: string;
  cons?: string;
};

type ReviewDraft = {
  outcome: "approve" | "reject" | "request_changes" | "abstain";
  comments?: string;
};

export default function DecisionRegisterPage() {
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<DecisionDetail | null>(null);
  const [summary, setSummary] = useState<Record<string, any> | null>(null);
  const [needingReview, setNeedingReview] = useState<DecisionRecord[]>([]);
  const [searchTitle, setSearchTitle] = useState("");
  const [searchContext, setSearchContext] = useState("");
  const [reviewOutcome, setReviewOutcome] = useState<ReviewDraft["outcome"]>("approve");
  const [reviewComment, setReviewComment] = useState("");
  const [linkedInput, setLinkedInput] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await decisionApi.list({
        status: statusFilter === "all" ? undefined : statusFilter,
        category: categoryFilter === "all" ? undefined : categoryFilter,
        page,
        limit: 20,
      });
      const payload = res.data as any;
      setDecisions(payload.decisions || payload.items || []);
      setTotal(payload.total || 0);
      setTotalPages(payload.totalPages || 1);
    } catch {
      setDecisions([]);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, categoryFilter]);

  const loadPanels = useCallback(async () => {
    try {
      const [summaryRes, reviewRes] = await Promise.all([
        decisionApi.summary(),
        decisionApi.dueForReview(),
      ]);
      setSummary(summaryRes.data);
      setNeedingReview(reviewRes.data || []);
    } catch {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadPanels();
  }, [loadPanels]);

  const openDetail = async (id: string) => {
    try {
      const res = await decisionApi.get(id);
      setDetail(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Could not load decision");
    }
  };

  const createDecision = async () => {
    setSaving(true);
    try {
      await decisionApi.create({
        title: searchTitle || "Untitled decision",
        context: searchContext || undefined,
        category: "technical",
        impact: "medium",
      });
      toast.success("Decision created");
      setSearchTitle("");
      setSearchContext("");
      load();
      loadPanels();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create decision");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (id: string, status: string) => {
    setSaving(true);
    try {
      await decisionApi.changeStatus(id, status as any);
      toast.success(`Decision moved to ${status}`);
      setDetail(null);
      load();
      loadPanels();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Transition rejected");
    } finally {
      setSaving(false);
    }
  };

  const addOption = async (id: string, option: OptionDraft) => {
    try {
      const created = await decisionApi.addOption(id, {
        title: option.title,
        description: `${option.pros || ""}${option.pros && option.cons ? "\n" : ""}${option.cons ? `Trade-offs: ${option.cons}` : ""}`,
        benefit_score: option.benefit_score,
        cost_score: option.cost_score,
        risk_score: option.risk_score,
      });
      toast.success("Option added and scored");
      const res = await decisionApi.get(id);
      setDetail(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to add option");
    }
  };

  const selectOption = async (decisionId: string, optionId: string) => {
    setSaving(true);
    try {
      await decisionApi.selectOption(decisionId, optionId);
      toast.success("Option selected — decision recorded");
      const res = await decisionApi.get(decisionId);
      setDetail(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Could not select option");
    } finally {
      setSaving(false);
    }
  };

  const submitReview = async (decisionId: string) => {
    setSaving(true);
    try {
      await decisionApi.addReview(decisionId, {
        outcome: reviewOutcome,
        comments: reviewComment || undefined,
      });
      toast.success("Review recorded");
      setReviewComment("");
      const res = await decisionApi.get(decisionId);
      setDetail(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Review rejected");
    } finally {
      setSaving(false);
    }
  };

  const supersede = async (id: string) => {
    setSaving(true);
    try {
      await decisionApi.supersede(id, {
        title: `Supersedes ${new Date().toISOString().slice(0, 10)}`,
      });
      toast.success("Decision superseded");
      setDetail(null);
      load();
      loadPanels();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Could not supersede");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Decision Register</h1>
          <p className="text-sm text-muted-foreground">
            ADR-style records with weighted option scoring, stakeholder review, supersession and outcome tracking
          </p>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Total decisions</p>
            <p className="text-2xl font-semibold">{summary.total}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Decision rate</p>
            <p className="text-2xl font-semibold">{summary.decision_rate}%</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Overturn rate</p>
            <p className="text-2xl font-semibold">{summary.overturn_rate}%</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Needing review</p>
            <p className="text-2xl font-semibold text-warning">{summary.needs_review}</p>
          </Card>
        </div>
      )}

      {needingReview.length > 0 && (
        <Card className="border-warning/40 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-medium">
            <Clock className="h-4 w-4 text-warning" /> Review due
          </p>
          <ul className="space-y-1 text-sm">
            {needingReview.slice(0, 5).map((decision) => (
              <li key={decision.id} className="flex justify-between">
                <button className="underline" onClick={() => openDetail(decision.id)}>
                  {decision.title}
                </button>
                <span className="text-muted-foreground">
                  {decision.review_due_date?.slice(0, 10)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="space-y-3 p-4">
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            value={searchTitle}
            onChange={(e) => setSearchTitle(e.target.value)}
            placeholder="Decision title"
          />
          <Input
            value={searchContext}
            onChange={(e) => setSearchContext(e.target.value)}
            placeholder="Context (optional)"
          />
        </div>
        <Button onClick={createDecision} disabled={saving || !searchTitle}>
          <Plus className="mr-2 h-4 w-4" /> Raise decision
        </Button>
      </Card>

      <Card className="flex gap-3 p-4">
        <div className="w-56">
          <Input
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            placeholder="Status"
          />
        </div>
        <div className="w-56">
          <Input
            value={categoryFilter}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
            placeholder="Category"
          />
        </div>
        <Button size="icon" variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </Card>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : decisions.length === 0 ? (
        <EmptyState
          title="No decisions"
          description="Raise a decision to start recording context, options and review."
        />
      ) : (
        <div className="space-y-3">
          {decisions.map((decision) => (
            <Card key={decision.id} className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <p className="font-medium">{decision.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {decision.reference && <code>{decision.reference} </code>}
                    {decision.category} · impact {decision.impact} · decided{" "}
                    {decision.decision_date ? decision.decision_date.slice(0, 10) : "—"}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="flex gap-1">
                    <Badge variant={(STATUS_BADGE[decision.status] as any) || "secondary"}>
                      {decision.status}
                    </Badge>
                    {decision.outcome_score !== 0 && (
                      <Badge variant="outline">outcome {decision.outcome_score}</Badge>
                    )}
                    {decision.superseded_by && (
                      <Badge variant="outline">
                        <GitBranch className="h-3 w-3" />
                      </Badge>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => openDetail(decision.id)}>
                      <FileSignature className="mr-2 h-4 w-4" /> Open
                    </Button>
                    {(ALLOWED_TRANSITIONS[decision.status] || []).map((s) => (
                      <Button key={s} size="sm" variant="outline" onClick={() => changeStatus(decision.id, s)}>
                        {s}
                      </Button>
                    ))}
                    {decision.status === "approved" && (
                      <Button size="sm" variant="outline" onClick={() => supersede(decision.id)}>
                        <Scale className="mr-2 h-4 w-4" /> Supersede
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Page {page} of {totalPages}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog open={Boolean(detail)} onOpenChange={(next) => !next && setDetail(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detail?.title}</DialogTitle>
            <DialogDescription>{detail?.context || detail?.question}</DialogDescription>
          </DialogHeader>

          {detail && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Badge variant={(STATUS_BADGE[detail.status] as any) || "secondary"}>{detail.status}</Badge>
                <Badge variant="outline">{detail.category}</Badge>
                <Badge variant="outline">impact {detail.impact}</Badge>
                <Badge variant="outline">
                  reviews {detail.review_tally ? Object.values(detail.review_tally).reduce((a, b) => Number(a) + Number(b), 0) : 0}
                </Badge>
              </div>

              {detail.decision && (
                <div>
                  <h3 className="text-sm font-medium">Decision</h3>
                  <p className="text-sm text-muted-foreground">{detail.decision}</p>
                </div>
              )}

              <div>
                <h3 className="mb-2 text-sm font-medium">Options</h3>
                {(detail.options || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No options scored yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.ranked_options.map((option) => (
                      <li
                        key={option.id}
                        className={`flex items-center justify-between rounded border p-2 ${option.selected ? "border-success" : ""}`}
                      >
                        <div>
                          <p className="text-sm font-medium">
                            {option.title} {option.selected && <CheckCircle2 className="inline h-4 w-4 text-success" />}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            benefit {option.benefit_score} · cost {option.cost_score} · risk {option.risk_score}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">score {option.score}</Badge>
                          {!option.selected && detail.status !== "approved" && (
                            <Button size="sm" variant="outline" onClick={() => selectOption(detail.id, option.id)}>
                              Select
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {detail.status !== "approved" && (
                  <form
                    className="mt-3 grid gap-2 md:grid-cols-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = new FormData(e.currentTarget);
                      addOption(detail.id, {
                        title: String(form.get("title") || ""),
                        benefit_score: Number(form.get("benefit") || 0),
                        cost_score: Number(form.get("cost") || 0),
                        risk_score: Number(form.get("risk") || 0),
                        pros: String(form.get("pros") || ""),
                        cons: String(form.get("cons") || ""),
                      });
                    }}
                  >
                    <Input name="title" placeholder="Option title" />
                    <Input name="benefit" type="number" defaultValue={5} placeholder="benefit" />
                    <Input name="cost" type="number" defaultValue={2} placeholder="cost" />
                    <Input name="risk" type="number" defaultValue={1} placeholder="risk" />
                    <Input name="pros" className="md:col-span-2" placeholder="pros (optional)" />
                    <Input name="cons" className="md:col-span-2" placeholder="cons (optional)" />
                    <Button type="submit" className="md:col-span-4">
                      Add option
                    </Button>
                  </form>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium">Reviews</h3>
                {(detail.review_records || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No reviews recorded.</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {detail.review_records.map((review) => (
                      <li key={review.id} className="flex items-center gap-2">
                        <Badge variant={review.outcome === "approve" ? "success" : "secondary"}>
                          {review.outcome}
                        </Badge>
                        <span className="text-muted-foreground">{review.comments}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {(detail.status === "under_review" || detail.status === "proposed") && (
                  <form
                    className="mt-3 space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitReview(detail.id);
                    }}
                  >
                    <div className="flex flex-wrap gap-3">
                      {(["approve", "reject", "request_changes", "abstain"] as const).map((outcome) => (
                        <label key={outcome} className="flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="review-outcome"
                            value={outcome}
                            checked={reviewOutcome === outcome}
                            onChange={() => setReviewOutcome(outcome)}
                          />
                          {outcome.replace("_", " ")}
                        </label>
                      ))}
                    </div>
                    <TextareaField
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Comments"
                      rows={2}
                    />
                    <Button type="submit" disabled={saving}>
                      Submit review
                    </Button>
                  </form>
                )}
              </div>

              {(detail.status === "approved" || detail.status === "under_review") && (
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => changeStatus(detail.id, "approved")} disabled={saving}>
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Approve
                  </Button>
                  <Button variant="outline" onClick={() => changeStatus(detail.id, "rejected")} disabled={saving}>
                    <XCircle className="mr-2 h-4 w-4" /> Reject
                  </Button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <Input
                  value={linkedInput}
                  onChange={(e) => setLinkedInput(e.target.value)}
                  placeholder="Link a related decision ID"
                />
                <Button
                  variant="outline"
                  onClick={async () => {
                    if (!linkedInput) return;
                    try {
                      await decisionApi.link(detail.id, linkedInput);
                      toast.success("Decisions linked");
                      setLinkedInput("");
                      openDetail(detail.id);
                    } catch (err: any) {
                      toast.error(err.response?.data?.message || "Could not link decisions");
                    }
                  }}
                >
                  Link
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}