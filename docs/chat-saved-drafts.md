# Saved chat drafts

The chat composer can explicitly save a text draft for the current conversation.
Drafts are private to the author and stored on the server. A saved draft can be
restored from another session, discarded, or sent through the normal message
endpoint. Sending a restored draft reuses its request ID, so an unconfirmed
delivery can be retried safely. Successful sends remove the matching draft
revision. Files can also be added to a saved draft through Draft options.
Unsaved text is not persisted by this workflow.

Under `/api/v1/private/chat/conversations/:id/draft`, GET returns the current
author's draft or null. PUT accepts `content`, `revision` (zero for creation),
and the existing `draft_id` when updating. An optional `request_id` preserves a
previous unconfirmed send. DELETE requires `revision` and `draft_id` query
parameters. Conflicting edits return 409. Reload before overwriting another
session's work. Active conversation membership is required for every operation.

Apply `ChatDrafts20261228003000` before deploying. Drafts are removed when the
owning user or conversation is physically deleted. Account retention and backup
policies also apply to saved content.

Attachments are subject to [chat upload ownership](chat-attachment-ownership.md).

Saved drafts can contain up to ten owned uploads. Adding files saves them with
the current saved text, or the composer text for a new draft. Remove files from
the saved draft or send the saved revision from Draft options. Sending consumes
the matching revision in the message transaction. A retry after a lost response
returns the original message using the saved request ID. Editing a draft in
another session invalidates an older revision. Upload bytes remain subject to
the existing private file backup and retention policies.

Apply `ChatDraftAttachments20270102100000` before deploying. Rollback is refused
while attachment drafts exist.
