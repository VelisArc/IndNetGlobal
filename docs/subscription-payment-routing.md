# Subscription payment routing

PayU hosted subscription checkout is available on `https://indnet.in` and
`https://www.indnet.in`. Both return to `https://indnet.in/payment/payu/callback`.
Other sites offer Razorpay and a link to the India site. Browser sessions are
origin-specific, so users may need to sign in again after switching. No session
tokens are included in the link. Local HTTP loopback is supported outside production.

The backend requires the browser's allowed Origin for PayU checkout and generates
the callback itself. The signed return is verified server-side, the quoted amount
is checked, and webhook receipts prevent duplicate activation. An unmatched payment
is rejected for activation and recorded for review.

Configure `PAYU_MERCHANT_KEY`, `PAYU_MERCHANT_SALT`, and `PAYU_ENV` on the backend.
Configure Razorpay's key, secret, and webhook secret separately. Ensure the India
frontend serves the callback route and can reach the same backend, and include the
India origins in CORS settings. In the PayU dashboard configure the subscription
webhook at `https://api.indnet.in/api/v1/webhooks/payu`. Browser returns and webhooks
share verification and idempotency handling. Dashboard configuration and a real
payment require merchant access and are not performed by this code.

## Private source backup

Install `pyzipper==0.4.0` in a local Python environment and run
`scripts/create-private-backup.py` with `--output` and `--password-file` pointing
to separate existing directories outside the repository. The script creates an
AES-256 ZIP, verifies it, and writes a random password separately. Store the
password in a password manager, then remove the plaintext password file after
confirming recovery. The archive includes tracked and unignored project files plus
local environment and key files found in the workspace. Remote-only secrets and
credential stores are not accessible to the script. Keep the archive private.
