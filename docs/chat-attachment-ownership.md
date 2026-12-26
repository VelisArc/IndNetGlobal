# Chat attachment ownership

The authenticated chat upload endpoint validates the file and records the
uploader and server-side file metadata. Only that uploader can attach the file
to a message. Message readers still need active conversation membership to
download an attachment. Client-supplied names, sizes and MIME types are ignored
when attaching a registered upload.

Apply `ChatUploadOwnership20261229110000` before deploying the API. Existing
message attachments remain readable under the existing access checks. An
upload that was not sent before deployment must be uploaded again before it
can be attached. Upload files and ownership records are included in the private
file and database recovery procedures respectively.

Message creation and recipient notifications commit together. Muted
participants and the sender are excluded. Replayed message requests do not
create another notification. Socket delivery follows commit and remains
best-effort.
