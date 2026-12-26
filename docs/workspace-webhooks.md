# Workspace webhooks

Operators can provision one Slack or Teams incoming webhook per organization using the backend environment variable `WORKSPACE_WEBHOOKS_JSON`. Its value is a JSON object mapping organization IDs to HTTPS webhook URLs. Workspace-managed configuration can override this fallback.

```json
{"organization-uuid":"https://hooks.slack.com/services/REPLACE/REPLACE/REPLACE"}
```

Supported hosts are `hooks.slack.com`, subdomains of `webhook.office.com`, and subdomains of `logic.azure.com`. Store the value in the deployment secret store. Never commit webhook URLs or expose them to the browser.

An active workspace administrator must enable Dispatch webhooks in Ecosystem Options using a browser session. Any opted-in administrator enables delivery for the workspace. Disabling the last opt-in stops subsequent deliveries, including queued jobs. Changing the configured URL also invalidates pending jobs for the old URL.

Messages contain the event type and event ID only. They exclude names, titles, record contents and other private details. Delivery uses the existing notification queue with retries and is visible in delivery history. The notification worker must be enabled. Providers may receive a duplicate if delivery succeeds but the worker stops before recording success.

## Workspace-managed endpoints

Workspace owners and administrators using a browser session can save, replace or
disable an endpoint in Ecosystem Options. Consent remains a separate setting.
URLs are encrypted using AES-256-GCM with workspace-bound authentication and
are never returned by the API. Disabling an endpoint also suppresses the
operator-provisioned fallback. Queued jobs are checked against the current URL
fingerprint and consent before delivery.

Provision `WORKSPACE_WEBHOOK_KEYS_JSON` as a secret JSON object mapping key IDs
to base64-encoded 32-byte keys, and set `WORKSPACE_WEBHOOK_ACTIVE_KEY_ID` to the
key used for new writes. Keep previous keys available while any stored endpoint
uses them. To rotate, add the new key to all instances, change the active ID,
then use Rotate encryption key for each managed endpoint before retiring the old key.
This preserves the endpoint fingerprint and does not require entering the URL again. Do not commit keys or
webhook URLs. Apply `WorkspaceWebhookConfigs20261229200000` before deployment.
Existing operator-provisioned endpoints remain available until a workspace saves
or disables its own endpoint.
