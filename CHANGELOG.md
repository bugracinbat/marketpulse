# Changelog

Project milestones describe features implemented in the repository, not deployed production releases.

## v1.0.0 — Portfolio release preparation (Phase 9)

- Reorganized README for a recruiter and engineering reviewer, with a concise walkthrough and documentation index.
- Added a system-design case study, interview reviewer guide, release checklist and archived reference CI evidence.
- Synchronized app/package version and lockfile metadata, without modifying dependency versions.
- Added a manual, main-only draft release workflow gated on successful checks for the selected commit. No cloud deployment or automatic public release.

## v0.8 milestone — Reliability and performance evidence

- Bounded HTTP snapshot, bid contention, independent bid and SSE benchmark runner.
- Machine-readable latency percentiles and status counts, explicit environment and workload metadata.
- Dedicated CI dependency failure/recovery and gateway restart scenarios using disposable services.
- Browser lab observations, desktop/mobile screenshots and documented candidate service objectives.

## v0.7 milestone — Personalized marketplace workspace

- Versioned local saved views, compact or comfortable density, configurable secondary columns and native accessible controls.
- Typed button primitive, incremental design tokens and Storybook examples.
- Pending bid intent separate from authoritative state, with validated committed-response reconciliation.
- Expanded unit and browser regression coverage and frontend architecture documentation.

## v0.6 milestone — Container delivery and Azure reference deployment

- Multi-stage non-root runtime image, full local Compose profile and secure listener defaults.
- Azure Terraform blueprint with managed identities, secret references, IP-restricted HTTPS ingress and health probes; external managed data services.
- CI container smoke tests and credential-free Terraform validation; manual OIDC image publishing, digest-based rollout and rollback runbook.
- No cloud deployment or provisioning performed.

## v0.5 milestone — Security and observability

- Optional signed cookie sessions, server-enforced viewer/bidder/operator roles and sign-in/sign-out UI.
- Origin validation, bounded request limits, session expiry, restrictive security headers.
- Role-scoped bid idempotency and additive durable actor attribution.
- Health probes, generated request IDs, structured audit logs, metrics, and opt-in OpenTelemetry trace export.
- Threat assessment, security setup and operational runbook; expanded security and browser regression tests.

## v0.4 milestone — Federated activity and documentation

- Separate Vite Module Federation host and activity builds.
- Versioned props contract, shared React singleton declarations, lazy module loading and a local fallback for remote failure.
- Standalone activity preview with interactive expansion.
- Separate output-size budgets and Playwright coverage for remote availability, fallback, interactions and preview.
- Added architecture, API, local operations, microfrontend and verification documentation.

## v0.3 milestone — Persistent auctions

- PostgreSQL-backed transactions, idempotent request IDs and durable bid history.
- Redis wake-up notification with database polling for catch-up.
- Simulated bid form and optional Compose services.
- Dedicated PostgreSQL/Redis CI integration job.

## v0.2 milestone — Live frontend at scale

- Versioned SSE patches and revision-gap recovery.
- Virtualization for 1,200 listings and paginated accessibility alternative.
- Storybook, axe, browser regressions and artifact size budgets.

## v0.1 milestone — Original marketplace

- Synthetic marketplace dashboard, search, filters, watchlist and metrics.
- Basic Node HTTP API and simulated real-time activity.
