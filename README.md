# MarketPulse

[![CI](https://github.com/bugracinbat/marketpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/bugracinbat/marketpulse/actions/workflows/ci.yml)

**Real-time auction marketplace operations console**, built as an original engineering portfolio project. It uses synthetic inventory and simulated bid events; no real transactions, employer code, proprietary assets, or customer data are involved.

![MarketPulse large-inventory dashboard with live simulated auction activity](docs/large-market.png)

[Original 24-listing dashboard screenshot](docs/dashboard.png)

## What it demonstrates

- React and strict TypeScript with a responsive, keyboard-accessible dashboard.
- TanStack Query for initial server state and cache reconciliation.
- A Node.js HTTP API and genuine Server-Sent Events (SSE), sending a full snapshot on connect and versioned bid patches approximately every 2.4 seconds in default demo mode.
- Automatic browser reconnection, stale-event rejection, pause/resume, validated messages and bounded activity history.
- Simulated bid submission with validation and idempotent retries; PostgreSQL transactions serialize competing bids and persist history.
- Optional Redis pub/sub wakes other API instances; durable database polling recovers missed notifications.
- Search, category filters, stable sorting, and a device-local persistent watchlist.
- Switch between 24 standard listings and a 1,200-listing stress demo. Virtual scrolling bounds rendered rows, with a 50-row paginated alternative for keyboard and assistive-technology navigation.
- Storybook component catalog, automated axe accessibility checks, and a production gzip bundle budget.
- Unit, HTTP/SSE integration, and Playwright browser regression tests, plus CI and dependency-audit gates.

## Run locally

Node.js 24+ and npm are required.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. The dev command starts Vite and the API together; Vite proxies `/api` to port 4174. For an optimized build:

```sh
npm run build
npm start
```

Open **http://127.0.0.1:4174**. No keys, account, database, or paid services are needed.

## Persistent full-stack mode

Docker Compose is optional and starts only local PostgreSQL 16 and Redis 7 services.

```sh
docker compose up -d --wait
DATABASE_URL=postgresql://marketpulse:marketpulse_dev@127.0.0.1:5432/marketpulse \
REDIS_URL=redis://127.0.0.1:6379 npm run dev
```

The API creates the schema and seeds each dataset once. Synthetic bids survive API restarts; the generator is disabled in persistent mode unless `SIMULATE_BIDS=1`. The UI's Bid action submits a whole-dollar amount and a request ID using `POST /api/bids?dataset=standard`. Successful replays return HTTP 200, new bids return 201, invalid/stale bids return 400/409. Redis is optional and accelerates change notifications; database catch-up runs every second even without Redis. Local demo credentials are not production secrets. To reset all synthetic data, stop the app and run `docker compose down -v` (deletes the local database volume).

## Architecture

```mermaid
flowchart LR
    A[React dashboard] --> Q[TanStack Query cache]
    A --> W[Local watchlist storage]
    Q -->|GET snapshot| API[Node HTTP API]
    A -->|POST simulated bid| API
    API --> M[Memory store or PostgreSQL]
    T[Optional bid generator] --> API
    M -->|Committed event log| API
    API <-->|Optional wake-up| R[Redis pub/sub]
    API -->|Snapshot + bid patches via SSE| E[EventSource]
    E --> Q
```

The shared market model is a pure TypeScript module consumed by both the server and UI. The browser first loads a snapshot, then opens an SSE connection. Each message is schema-checked; bid patches carry both base and next revision. Stale messages are ignored, and a revision gap triggers a reconnect with a fresh snapshot. Unchanged listing objects retain their references. The SSE response is closed when the component unmounts or updates are paused. The server caps activity history and concurrent connections and disconnects slow consumers.

See [architecture decisions](docs/architecture.md) for constraints and trade-offs.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run check:budget
npm run build:storybook
npx playwright install chromium
npm run test:e2e
npm audit --audit-level high
```

The GitHub Actions pipeline uses Ubuntu 24.04, Node 24, read-only repository permissions, deterministic npm installation, and independent security audit validation. Browser tests use Chromium and run against the built application. A separate persistence job uses PostgreSQL and Redis service containers to verify transaction concurrency, persistence across pools, idempotency, notification delivery, and cross-instance SSE. The default test command skips infrastructure-specific cases without test connection URLs.

## Component catalog

`npm run storybook` opens isolated metric, connection-status, and listing-table examples at http://localhost:6006. `npm run build:storybook` produces a static catalog.

## Performance experiment

A deterministic 1,200-listing fixture measured 194,721 bytes for one complete JSON snapshot and 307 bytes for a single bid patch (about 99.84% fewer uncompressed payload bytes). This is a controlled message-size comparison, not a load test or production networking benchmark. The browser regression checks that fewer than 40 data rows are mounted in virtual mode, the last rows can be reached, and the paginated alternative works. Production bundle checks enforce 110 KiB gzip JavaScript and 15 KiB gzip CSS thresholds.

## Planned improvements

- Authentication, authorization, rate limits, deployment configuration and observability.
- Auction lifecycle management and explicit retention policies for durable bid events.
- Further manual assistive-technology testing, cross-browser coverage, and production-scale profiling.
- Container hosting with health checks and observability.

Microfrontends, authentication, cloud deployment, and production-scale load testing are **not implemented** in this release. This is a local demo, not a production auction service.
