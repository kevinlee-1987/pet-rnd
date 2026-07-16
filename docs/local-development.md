# Local Development

## Prerequisites

- Node.js 20+
- Docker Desktop or Docker Engine with Compose

## Start infrastructure

Windows one-click startup:

```bat
start-dev.bat
```

The script creates `.env` from `.env.local.example` when missing, starts PostgreSQL and Redis, applies migrations, generates Prisma Client, then opens separate terminals for the app and worker. The default app port is `3417`.

To override the app port:

```bat
set PET_RND_PORT=3500
start-dev.bat
```

Manual startup:

```bash
cp .env.local.example .env
npm run dev:infra
npm run db:migrate:deploy
npm run prisma:generate
```

This starts:

- PostgreSQL on `127.0.0.1:55432`
- Redis on `127.0.0.1:56379`

## Run application processes

Use two terminals:

```bash
npm run dev
```

```bash
npm run worker
```

The app reads `DATABASE_URL` and `REDIS_URL` from `.env`.

### Supervised dev (auto-restart)

For long sessions, run the guard instead of separate app/worker terminals — it launches both, health-checks the dev server (`/api/health`), and auto-restarts either on crash or repeated health failure:

```bash
npm run dev:guard
```

Ctrl+C once stops all supervised children. Port from `PET_RND_PORT` (default 3417).

## Backend health checks

With the default local port, the backend health endpoints are:

- Health: `http://localhost:3417/api/health`
- Readiness: `http://localhost:3417/api/ready`
- Brands UI: `http://localhost:3417/brands`
- Source Products UI: `http://localhost:3417/source-products`
- Brands: `http://localhost:3417/api/brands`
- Source Products: `http://localhost:3417/api/source-products`
- Jobs: `http://localhost:3417/api/jobs`

Create a brand source:

```bash
curl -X POST http://localhost:3417/api/brands ^
  -H "Content-Type: application/json" ^
  -d "{\"name\":\"Demo Brand\",\"domain\":\"demo.example\",\"enabled\":true,\"policy\":{\"adapterType\":\"http-sitemap\",\"sitemapUrl\":\"https://demo.example/sitemap.xml\"}}"
```

Trigger source discovery for the seeded brand:

```bash
curl -X POST http://localhost:3417/api/brands/BRAND_ID/discover
```

The seed brand points to local mock source pages:

- Sitemap: `http://localhost:3417/mock-source/sitemap.xml`
- Product page: `http://localhost:3417/mock-source/products/pet-carrier`

Trigger a single product fetch:

```bash
curl -X POST http://localhost:3417/api/brands/BRAND_ID/fetch-product ^
  -H "Content-Type: application/json" ^
  -d "{\"url\":\"https://example.com/products/item\"}"
```

## Validate locally

```bash
npm run typecheck
npm run lint
npm run test:domain
npm run prisma:validate
npm run build
```

Optional R2 contract test:

```bash
npm run test:r2-contract
```

If R2 variables are missing, the contract test exits successfully and reports that it was skipped.

## Stop infrastructure

```bash
npm run dev:infra:down
```

To delete local database and Redis volumes:

```bash
docker compose down -v
```
