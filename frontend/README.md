# IndNetGlobal Frontend

Next.js frontend for IndNetGlobal.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Production Checks

```bash
npm run lint
npm run build
npm run pages:build
```

`pages:build` builds the app with OpenNext for Cloudflare and prepares the
Cloudflare Pages static output at `.vercel/output/static`.

## Cloudflare Deployment

For the existing Cloudflare Pages project:

- Build command: `npm run pages:build`
- Build output directory: `.vercel/output/static`
- Config file: `wrangler.toml`

For a full SSR OpenNext deployment to Cloudflare Workers, use
`worker.wrangler.jsonc` through the provided scripts:

```bash
npm run pages:preview
npm run pages:deploy
```
