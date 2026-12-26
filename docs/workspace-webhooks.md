# Workspace webhooks

Operators can provision one Slack or Teams incoming webhook per organization using the backend environment variable `WORKSPACE_WEBHOOKS_JSON`. Its value is a JSON object mapping organization IDs to HTTPS webhook URLs.

```json
{"organization-uuid":"https://hooks.slack.com/services/REPLACE/REPLACE/REPLACE"}
```

Supported hosts are `hooks.slack.com`, subdomains of `webhook.office.com`, and subdomains of `logic.azure.com`. Store the value in the deployment secret store. Never commit webhook URLs or expose them to the browser.

An active workspace administrator must enable Dispatch webhooks in Ecosystem Options using a browser session. Any opted-in administrator enables delivery for the workspace. Disabling the last opt-in stops subsequent deliveries, including queued jobs. Changing the configured URL also invalidates pending jobs for the old URL.

Messages contain the event type and event ID only. They exclude names, titles, record contents and other private details. Delivery uses the existing notification queue with retries and is visible in delivery history. The notification worker must be enabled. Providers may receive a duplicate if delivery succeeds but the worker stops before recording success.
