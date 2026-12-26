# Document signing lifecycle

Workspace administrators and procurement managers can create a signing link from the Documents workspace. Share the link through an approved private channel. The link is a bearer credential and is displayed only when created or reissued. The history list never returns it.

A signer can download the authorized document for review while the request is pending and unexpired. Downloads are limited to the document's private stored file and use no-store responses. A new document revision or deletion cancels pending requests. Managers can cancel a pending request or reissue a pending or expired request. Reissue invalidates the old link and creates a new seven-day link. Signed requests cannot be changed through these controls.

Signing records the document version and signature hash in the audit trail. Typed signatures and bearer links do not independently verify the signer's identity. The application does not send signing invitations by email.

The isolated integration check is `node test/document-signing-lifecycle.integration.cjs` after the backend build.
