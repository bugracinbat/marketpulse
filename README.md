# MarketPulse

**A real-time auction operations console — built to demonstrate senior frontend architecture, transactional full-stack workflows, and resilient event delivery.**

[![CI](https://github.com/bugracinbat/marketpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/bugracinbat/marketpulse/actions/workflows/ci.yml)
[![Reliability](https://github.com/bugracinbat/marketpulse/actions/workflows/reliability.yml/badge.svg)](https://github.com/bugracinbat/marketpulse/actions/workflows/reliability.yml)
[![Deployment checks](https://github.com/bugracinbat/marketpulse/actions/workflows/deployment-checks.yml/badge.svg)](https://github.com/bugracinbat/marketpulse/actions/workflows/deployment-checks.yml)

[Quick start](#quick-start) · [Engineering highlights](#engineering-highlights) · [Architecture](#system-architecture) · [Measured evidence](#measured-evidence) · [Documentation](#documentation) · [Engineering case study](docs/case-study.md)

![MarketPulse desktop dashboard showing the 1,200-listing virtual table, market metrics and activity panel](docs/evidence/desktop.png)

*Actual Chromium CI capture from the reliability milestone (synthetic data, updates paused for demonstration). [Mobile capture](docs/evidence/mobile.png) · [Evidence provenance](docs/evidence.md).*

## What is MarketPulse?

MarketPulse models an auction operator's workflow: monitor a changing inventory, search and watch listings, personalize the workspace, submit simulated bids and follow live activity. This is a functional engineering portfolio, not a static mockup. The browser communicates with a Node HTTP API, processes versioned SSE messages and optionally persists transactions in PostgreSQL.

All listings, prices, sellers and transactions are synthetic. No employer code, customer records or real payments are involved. The project is an AI-assisted portfolio collaboration, designed to be run, inspected and explained independently. No deployed production system or service-level guarantee is claimed.

## Engineering highlights

| Challenge | Design decision |
| --- | --- |
| Large, dynamic datasets | Virtualize the native table with a separate paginated accessibility path; support named saved views and compact layouts |
| Live server state | One TanStack Query cache with versioned patches, stale-event filtering and gap recovery |
| Concurrent bid correctness | Transactional PostgreSQL writes with row locking, idempotency and durable events |
| Independent frontend delivery | Vite Module Federation activity remote, shared React runtime, timeout and local fallback |
| Dependency degradation | Redis accelerates notification; database polling remains the durable recovery path |
| Secure demo | Optional signed HttpOnly cookies, role authorization, origin checks, rate limits and health probes |
| Delivery and operations | Multi-stage non-root Docker image, Terraform Azure blueprint, OIDC publishing and structured telemetry |
| Regression prevention | Strict TypeScript, Storybook, Playwright/axe, artifact size gates, dependency audits and fault-injection CI |

**Stack:** React · TypeScript · Vite · Module Federation · TanStack Query / Virtual · Node.js · PostgreSQL · Redis · OpenTelemetry · Docker · Terraform · Playwright · Storybook

## Quick start

Requires **Node.js 24+** and npm. No database, account, API key or paid service is required.

```bash
git clone https://github.com/bugracinbat/marketpulse.git
cd marketpulse
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. The dev command builds the activity remote first, then starts Vite and the Node API. For a production-style local build:

```bash
npm run build
npm start
```

Open **http://127.0.0.1:4174**. The activity feature also has an [isolated preview](http://127.0.0.1:4174/remotes/activity/) when the gateway is running. Run `npm run storybook` for the component catalog (port 6006).

### Five-minute reviewer walkthrough

1. Watch a listing, open the Watchlist, then return to Marketplace.
2. Choose **Stress demo · 1,200**; compare virtual scrolling and paged navigation.
3. Open **Customize table and saved views**, change density and columns, and save a named view. Reload and apply the view.
4. Place a simulated bid above the current price; inspect pending vs confirmed state and the activity panel.
5. Pause/resume live updates. Block the remote asset request in developer tools, reload, and verify the host falls back to a local activity feed.

See the [reviewer guide](docs/reviewer-guide.md) for the exact commands, architecture discussion and limits.

### Optional persistent or protected mode

Run the full local container stack with:

```bash
docker compose --profile app up --build --wait
```

Open http://127.0.0.1:4174. PostgreSQL and Redis run in local containers; the app uses synthetic data and its loopback-published development configuration. Stop with `docker compose --profile app down`. The database volume persists unless you intentionally add `-v`. See the [development guide](docs/development.md) and [deployment guide](docs/deployment.md).

For signed role sessions, follow [protected-mode setup](docs/security.md#running-protected-mode). This is a shared-role demonstration, not individual identity management. Do not expose the unauthenticated mode publicly.

## System architecture

```mermaid
flowchart LR
    subgraph Browser
        H["React host · UI and workspace"]
        Q["TanStack Query · authoritative cache"]
        A["Federated activity remote"]
        F["Local fallback"]
        H --> Q
        H -->|"versioned props"| A
        H -. "remote failure" .-> F
    end
    S["Independent remote artifact"] -->|"runtime module"| H
    N["Node gateway · auth and telemetry"] -->|"snapshot + SSE"| Q
    H -->|"idempotent POST bid"| N
    N --> M["Memory store · default"]
    N --> P[("PostgreSQL · optional")]
    N <-->|"wake-up"| R[("Redis · optional")]
    P --> G["Second gateway · durable polling"]
    R -.-> G
```

The shell owns server state, the SSE connection and device-local preferences. The remote owns presentation state and accepts typed props; it does not fetch its own market data. PostgreSQL is authoritative in persistent mode. Redis is optional acceleration, not a source of truth.

[System design](docs/system-design.md) · [Microfrontend contract](docs/microfrontends.md) · [Decision records](docs/architecture.md)

## Measured evidence

The numbers below come from bounded synthetic experiments, **not production traffic**. The raw reference recordings and CI provenance are archived in [evidence](docs/evidence.md).

| Experiment | Observed result |
| --- | --- |
| Full snapshot vs one bid patch | 194,721 vs 307 uncompressed JSON bytes (99.84% reduction) |
| 1,200-record inventory | 14 data rows mounted in the recorded Chromium viewport |
| Same-price contention | Exactly 1 accepted bid, 11 expected conflicts, replay returns original commit |
| Cross-gateway delivery | 8 of 8 SSE subscribers received the committed update |
| Dependency failures | Redis polling fallback and PostgreSQL readiness/recovery verified |
| Host JS / CSS artifacts | 140.74 / 3.85 KiB gzip at Phase 8; budgets 145 / 15 KiB |

Run `npm run benchmark` for the bounded loopback tests. CI records latency percentiles, status counts, environment metadata and browser evidence. See [reliability methodology](docs/reliability.md).

## Documentation

| Guide | What it covers |
| --- | --- |
| [Engineering case study](docs/case-study.md) | Problem, design decisions, quantified evidence and limitations |
| [Reviewer guide](docs/reviewer-guide.md) | Demo script and technical interview prompts |
| [Evidence archive](docs/evidence.md) | Raw reports, screenshots and provenance |
| [System design](docs/system-design.md) | Boundaries, data model, transactions and event recovery |
| [Microfrontends](docs/microfrontends.md) | Independent build, contract, runtime loading and fallback |
| [API reference](docs/api.md) | Routes, payloads, status codes, idempotency and SSE |
| [Frontend workspace](docs/frontend-workspace.md) | Preferences, table behavior and bid reconciliation |
| [Development](docs/development.md) | Commands, environment variables and troubleshooting |
| [Deployment](docs/deployment.md) | Docker, Azure Terraform blueprint, OIDC, costs and rollback |
| [Security](docs/security.md) | Threat model, permissions, credentials and residual risks |
| [Observability](docs/observability.md) | Metrics, health, trace correlation and runbook |
| [Testing and performance](docs/verification.md) | Tests, budgets and coverage gaps |
| [Reliability](docs/reliability.md) | Workload methodology, recovery and candidate objectives |
| [Architecture decisions](docs/architecture.md) | Alternatives and conscious trade-offs |
| [Release notes](docs/release-v1.0.0.md) | Portfolio release scope and release checklist |
| [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) | Milestone history and development conventions |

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
npm run benchmark
```

CI also builds the Docker image, validates Terraform without credentials, and runs persistent integration and fault-recovery tests against disposable PostgreSQL/Redis services. Tests that require dedicated services skip when their test URLs are absent. [Verification details](docs/verification.md).

## Scope and roadmap

The nine initial portfolio milestones are represented in [the changelog](CHANGELOG.md): application, browser performance, persistence, federation, security/observability, deployment blueprint, workspace, reliability and presentation. Version 1.0 marks the portfolio milestone, not a production launch.

- Implemented: default local demo, independent remote, durable optional backend, protected demo, container delivery, Azure infrastructure blueprint, personalized workspace and bounded recovery experiments.
- Not implemented: production identity provider, distributed rate limits/revocation, full database migration/retention, field Core Web Vitals, visual regression baseline, multi-browser/manual accessibility certification, production load/soak and deployed SLOs.
- Hosted demo: no cloud resources have been provisioned; [deployment options and prerequisites](docs/deployment.md) require a separate decision before spending or exposing the application.

**Repository:** [bugracinbat/marketpulse](https://github.com/bugracinbat/marketpulse)
