# MarketPulse

**A real-time auction operations console exploring frontend architecture, distributed event delivery and resilient full-stack workflows.**

[![CI](https://github.com/bugracinbat/marketpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/bugracinbat/marketpulse/actions/workflows/ci.yml)

React · TypeScript · Module Federation · Node.js · PostgreSQL · Redis · OpenTelemetry · TanStack Query · Playwright

[Quick start](#quick-start) · [Deployment](docs/deployment.md) · [Frontend workspace](docs/frontend-workspace.md) · [Reliability](docs/reliability.md) · [Architecture](#system-architecture) · [Documentation](#documentation) · [Verification](#verification) · [Project history](CHANGELOG.md)

![MarketPulse marketplace dashboard with virtualized inventory and live simulated bids](docs/federated-dashboard.jpg)

*v0.4 dashboard capture: 1,200 synthetic listings, watched inventory and the live activity remote populated by real simulated bid mutations.*

## What is MarketPulse?

MarketPulse is an original engineering portfolio project that models a marketplace operator's workflow: monitor auctions, find and watch inventory, submit synthetic bids and follow live activity. It is intentionally more than a static UI: the browser connects to a real Node.js API, versioned SSE messages keep data synchronized, and an optional database-backed implementation commits bids transactionally.

The repository is a practical demonstration of architectural decisions and their costs, not a claim of running production infrastructure. All inventory and amounts are synthetic. No employer code, customer records, payments or real auctions are involved.

| Capability | Implementation |
| --- | --- |
| Real-time marketplace | Full snapshot + versioned SSE patches; reconnect and revision-gap recovery |
| Large inventory | 24-item dataset and deterministic 1,200-item stress fixture; virtual table and accessible paged alternative |
| Bid submission | Validated whole-dollar amount, idempotent request ID and transactional updates |
| Durable backend | PostgreSQL stores inventory, dataset revision and bid history; Redis accelerates gateway notifications |
| Microfrontend | Activity remote independently built and loaded by the Vite host using Module Federation; shared React singletons and local failure fallback |
| Protected demo | Opt-in signed cookie sessions, viewer/bidder/operator authorization, origin checks and request limits |
| Observability | Request correlation, audit logs, role-attributed durable bid events, health probes, metrics and opt-in OTLP traces |
| Quality | Strict TypeScript, unit/integration tests, Playwright, axe, Storybook, bundle budgets and dependency audit |

## Quick start

Node.js **24+** and npm are required. No database, account, API key or paid service is required for the default demo.

```bash
git clone https://github.com/bugracinbat/marketpulse.git
cd marketpulse
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. The command builds the activity remote first, then starts Vite and the Node API on port 4174. For a production-style local build:

```bash
npm run build
npm start
```

Open **http://127.0.0.1:4174**. Explore the [isolated activity preview](http://127.0.0.1:4174/remotes/activity/) (after starting the application), or run `npm run storybook` at port 6006.

### Try a workflow

1. Search for a listing and add it to the watchlist.
2. Switch the dataset to **Stress demo · 1,200**. Compare virtual scrolling and the paged table.
3. Place a simulated bid above the current value. Watch the activity panel update.
4. Pause and resume the live stream.
5. Disable the remote's network request in browser developer tools and reload. The host offers a lightweight local activity feed while the marketplace remains usable.

### Optional persistent mode

Docker with Compose is required only for this mode.

```bash
docker compose up -d --wait
DATABASE_URL=postgresql://marketpulse:marketpulse_dev@127.0.0.1:5432/marketpulse \\
REDIS_URL=redis://127.0.0.1:6379 npm run dev
```

The local PostgreSQL 16 and Redis 7 containers bind to loopback. Seed data persists across API restarts. The simulator is off by default when using PostgreSQL; manually submit bids or set `SIMULATE_BIDS=1`. The password is intentionally a local development placeholder, not a production secret. See the [development guide](docs/development.md) for configuration and recovery.

### Optional protected mode

The default remains a no-account local demo. To enable role-based sign-in, generate local session and role secrets using the [security setup guide](docs/security.md#running-protected-mode). The protected API verifies a signed HttpOnly session cookie and checks role permissions on the server. Health and metrics endpoints and optional OpenTelemetry export are documented in the [observability guide](docs/observability.md).

## System architecture

```mermaid
flowchart LR
    subgraph Browser
        H["React host · filters, watchlist, bidding"]
        Q["TanStack Query · single market cache"]
        A["Activity remote · presentation and UI state"]
        F["Local fallback"]
        H --> Q
        H -->|"typed props"| A
        H -. "remote failure" .-> F
    end
    S["Independent activity assets · remoteEntry.js"]
    S -->|"runtime module"| H
    Q <-->|"snapshot + SSE patches"| N["Node HTTP API"]
    H -->|"POST /api/bids"| N
    N --> M["Memory store (default)"]
    N --> P[("PostgreSQL · optional")]
    N <-->|"wake-up"| R[("Redis · optional")]
    P --> G["Other gateway · durable catch-up"]
    R -.-> G
```

The shell owns the server-state cache and SSE connection. The activity remote receives a versioned TypeScript props contract; it does not establish its own API connection or import the shell's state. A failed remote does not take the rest of the marketplace offline. PostgreSQL, when configured, is the source of truth; Redis is notification infrastructure, not a durable queue.

See [system design](docs/system-design.md) and [microfrontend design](docs/microfrontends.md) for the complete diagrams and failure model.

## Documentation

| Guide | What's inside |
| --- | --- |
| [System design](docs/system-design.md) | Component boundaries, data model, transaction sequence, event recovery, trade-offs |
| [Microfrontends](docs/microfrontends.md) | Host/remote contracts, shared dependencies, separate build and release procedure, fallback |
| [API reference](docs/api.md) | Routes, payloads, status codes, bid idempotency, SSE frames and examples |
| [Development & operations](docs/development.md) | Local commands, environment variables, Docker, troubleshooting and reset |
| [Security model](docs/security.md) | Role permissions, signed sessions, threat assessment, residual risks and local setup |
| [Observability](docs/observability.md) | Health checks, metrics, traces, correlated audit logs and incident runbook |
| [Testing & performance](docs/verification.md) | Test matrix, reproducible measurements, bundle budgets and known coverage gaps |
| [Architecture decisions](docs/architecture.md) | Decision records and alternative approaches |
| [Frontend workspace](docs/frontend-workspace.md) | Saved views, table preferences, UI primitives and bid reconciliation |
| [Project history](CHANGELOG.md) | Feature milestones and documentation updates |
| [Contributing](CONTRIBUTING.md) | Change checklist, development conventions and PR expectations |

## Verification

```bash
npm run lint
npm run typecheck
npm run check:docs
npm test
npm run build
npm run check:budget
npm run build:storybook
npx playwright install chromium
npm run test:e2e
npm audit --audit-level high
```

CI additionally uploads separately downloadable host and remote artifacts and checks local documentation links. CI runs the default validation and vulnerability audit separately from actual PostgreSQL and Redis integration tests. Infra-specific tests are skipped locally unless their test URLs are provided.

**Measured payload experiment:** for a deterministic 1,200-listing fixture, one complete JSON snapshot was **194,721 bytes**, versus **307 bytes** for one bid patch — **99.84% fewer uncompressed payload bytes**. This is not a production throughput or latency claim. See [verification methodology](docs/verification.md).

## Scope and roadmap

- [x] React dashboard, filtering, watchlist and SSE
- [x] Virtualized and paged inventory, versioned patches, quality gates
- [x] PostgreSQL transactions, idempotency, Redis notification and cross-gateway recovery
- [x] Separately built federated activity feature and fallback
- [x] Optional demo authentication, role authorization, rate limits, observability and health endpoints
- [ ] Production identity provider, distributed revocation/rate limits, telemetry deployment and security review
- [ ] Deployment pipeline and production-grade migration/retention strategy
- [x] Bounded reproducible load and dependency recovery experiments
- [ ] Multi-browser, manual accessibility and production-scale load/soak testing

This is a **local engineering demonstration**, not a production-ready auction platform. Protected mode is a shared-role local demonstration—not production identity management. Default mode is unauthenticated; neither mode is intended for public exposure. There is no payment processing, public deployment or verified production-scale load profile.

**Repository:** [bugracinbat/marketpulse](https://github.com/bugracinbat/marketpulse)

## Container delivery and Azure deployment

Run the complete local container stack with `docker compose --profile app up --build --wait`. The default native demo still needs no infrastructure. The Azure Terraform blueprint and manual OIDC image publishing workflow are documented in [the deployment guide](docs/deployment.md). This is an undeployed portfolio implementation; cloud resources and billing require a separate explicit decision.

## Personalized workspace

Customize row density and optional columns, save named filter/layout views locally, and distinguish pending bid intent from the confirmed auction price. See [frontend workspace architecture](docs/frontend-workspace.md).

## Reliability experiments

Run `npm run benchmark` for bounded HTTP, contention and SSE measurements. CI additionally exercises disposable PostgreSQL/Redis failures and recovery, records percentile/status summaries, and captures frontend lab metrics and screenshots. See [reliability methodology](docs/reliability.md). These synthetic results are not production SLAs.
