# MarketPulse

[![CI](https://github.com/bugracinbat/marketpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/bugracinbat/marketpulse/actions/workflows/ci.yml)

**Real-time auction marketplace operations console**, built as an original engineering portfolio project. It uses synthetic inventory and simulated bid events; no real transactions, employer code, proprietary assets, or customer data are involved.

![MarketPulse dashboard with live simulated auction activity](docs/dashboard.png)

## What it demonstrates

- React and strict TypeScript with a responsive, keyboard-accessible dashboard.
- TanStack Query for initial server state and cache reconciliation.
- A Node.js HTTP API and genuine Server-Sent Events (SSE), broadcasting versioned full snapshots approximately every 2.4 seconds.
- Automatic browser reconnection, stale-event rejection, pause/resume, validated messages and bounded activity history.
- Search, category filters, stable sorting, and a device-local persistent watchlist.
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

## Architecture

```mermaid
flowchart LR
    A[React dashboard] --> Q[TanStack Query cache]
    A --> W[Local watchlist storage]
    Q -->|GET snapshot| API[Node HTTP API]
    API --> M[In-memory auction model]
    T[Simulated bid generator] --> M
    M -->|Versioned snapshots via SSE| E[EventSource]
    E --> Q
```

The shared market model is a pure TypeScript module consumed by both the server and UI. The browser first loads a snapshot, then opens an SSE connection. Each message is schema-checked and applied only if its revision is newer. Every event supplies a full snapshot, so recovery does not require an event replay log. The SSE response is closed when the component unmounts or updates are paused. The server caps activity history and concurrent connections and disconnects slow consumers.

See [architecture decisions](docs/architecture.md) for constraints and trade-offs.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit --audit-level high
```

The GitHub Actions pipeline uses Ubuntu 24.04, Node 24, read-only repository permissions, deterministic npm installation, and independent security audit validation. Browser tests use Chromium and run against the built application.

## Planned improvements

- Persistent inventory and transaction history (PostgreSQL).
- Redis event fan-out and replay if horizontal scaling becomes necessary.
- Dedicated component boundaries and Storybook.
- Measured rendering and accessibility benchmarks; larger datasets with virtualization.
- Container hosting with health checks and observability.

Microfrontends, database persistence, authentication, cloud deployment, and production-scale load testing are **not implemented** in this release. This is a local demo, not a production auction service.
