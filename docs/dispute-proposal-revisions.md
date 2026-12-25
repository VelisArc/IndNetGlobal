# Dispute proposal revisions

Case mutations lock the dispute row before reading or changing its state. Concurrent messages are preserved. A seller submits the current `expected_proposal_id` when revising a proposal. A buyer accepts a specific `proposal_id`. Stale requests receive a conflict and must be refreshed.

Each revision retains its terms, author and timestamp in `proposal_history`. Acceptance records the exact revision ID. Escalated cases are managed by platform review. Final cases cannot be reopened, and a resolved or rejected case can be closed without changing its resolution.

Actionable resolutions enter fulfillment tracking. Sellers submit a reference and evidence, buyers confirm or challenge, and platform operations can confirm or request changes. Each action checks the current settlement revision and retains its history. Challenged fulfillments can be filtered in the admin dispute console. Historical actionable resolutions are backfilled as pending for review.
An order with outstanding fulfillment remains protected from a new dispute until the fulfillment is confirmed.
Workspace Operations exposes proposal and fulfillment actions to the responsible party. Signals can be converted into linked tasks. Platform review remains in the admin dispute console.

The migration backfills an identifier and initial history entry for existing proposals. Drain older dispute writers during deployment because they do not enforce proposal IDs or row locking. Resolution labels record the agreement; they do not initiate a refund or replacement automatically.
