# Deal Intelligence signals

The assistant computes deterministic, workspace-scoped signals from existing records.
Operational attention includes overdue inbound plans, submitted stocktakes, overdue and
blocked operations tasks, and shipments marked lost or returned in the last 30 days.
Each operational item includes its source, condition and observation time.
Inbound dates use the UTC calendar day. A blocked task may also be overdue.
Links open the relevant workspace for review. Recommendations never modify records.
Workspace dispute managers also see seller proposal, buyer decision and fulfillment
review counts for their own organization. Other roles do not receive dispute counts
or counts of dispute-linked operations tasks.

The sourcing risk score remains based on delivery, order, BOM and supplier history.
The interface identifies insufficient history when no factors are available.
Recommendation rule scores are heuristic ranking values and are not probabilities.
Purchase-order totals are grouped by currency without exchange-rate conversion.
