# IndNetGlobal Backend

NestJS backend for the IndNetGlobal B2B supplier network, procurement workspace, subscriptions, payments, documents, analytics, realtime messaging, and geo-commerce services.

## Runtime

- Node.js service built with NestJS and TypeORM
- PostgreSQL primary database
- Optional Redis, Elasticsearch, SMTP/Resend, Twilio, Razorpay, and object storage integrations
- Global validation pipe with strict DTO whitelisting
- JWT authentication, session tracking, organization scoping, audit logs, and request throttling

## Security Controls

- Per-client request throttling using normalized CDN/proxy headers
- Production-only required JWT secrets
- Strict CORS allow-list configuration
- Security headers through Helmet
- Request body limits for JSON, forms, and webhooks
- Single-use password reset OTP flow
- Session invalidation on password reset and password change
- Organization mismatch protection on private APIs

## Private Procurement API

Base: `/api/v1/private/procurement`

Required header: `Authorization: Bearer <token>`

- `POST /blueprints`
- `GET /blueprints`
- `GET /blueprints/:id`
- `POST /blueprints/:id/bom-items`
- `POST /bom-items/:id/supplier-matches`
- `POST /quote-requests`
- `GET /quote-requests`
- `POST /quotes`
- `GET /quote-requests/:id/quotes`
- `GET /quotes/:id`
- `POST /approvals`
- `POST /approvals/:id/decision`
- `GET /approvals`
- `POST /purchase-orders/from-quote`
- `GET /purchase-orders`
- `GET /purchase-orders/:id`

## Authentication API

Base: `/api/v1/auth`

- `POST /register`
- `POST /login`

## Environment

Required in production:

- `JWT_SECRET`
- `JWT_REFRESH_SECRET`

Important optional settings:

- `CORS_ORIGINS`
- `RATE_LIMIT_WINDOW_MS`
- `RATE_LIMIT_MAX_REQUESTS`
- `TRUST_PROXY_HOPS`
- `JSON_BODY_LIMIT`
- `FORM_BODY_LIMIT`
- `WEBHOOK_BODY_LIMIT`
- `RESEND_API_KEY`
- `SMTP_HOST`
- `SMTP_USER`
- `SMTP_PASS`
- `REDIS_URL`
- `ELASTICSEARCH_URL`

## Development

```bash
npm install
npm run start:dev
```

## Validation

```bash
npm run test
npm run test:e2e
npm run build
```

## Deployment Notes

Set production secrets before boot, configure public frontend domains in `CORS_ORIGINS`, and set `TRUST_PROXY_HOPS` to match the deployment path through CDN, load balancer, and proxy layers. For Cloudflare or similar edge deployments, keep client IP headers enabled so throttling is isolated to the requester instead of a shared proxy address.
