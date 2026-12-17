# Architecture decisions

## 001 — SSE instead of WebSocket

Status: implemented.

User watchlist actions are local. Bid submissions use ordinary HTTP POST requests. Server-to-client updates are one-directional, so an EventSource connection is sufficient. Browsers handle reconnect attempts and the server sends a fresh snapshot immediately on connect.

Trade-off: SSE is not intended for bid submission. The bid endpoint uses ordinary validated HTTP mutations; reassess WebSocket only when transport requirements justify it.

## 002 — Versioned snapshots and bid patches

Status: implemented; supersedes broadcast-full-snapshot design in v0.1.

On connection, the server sends a complete snapshot. Subsequent bid events carry the base revision, next revision, updated listing and event. The browser validates patches, ignores stale/duplicate updates and reconnects for a new snapshot on gaps or malformed data. Unchanged listing references are preserved so memoized rows need not render again.

A deterministic 1,200-listing test measured 194,721 bytes for the full JSON snapshot vs 307 bytes for one patch, before transport framing/compression. This is a fixture-level payload comparison, not production throughput or latency.

Trade-off: a gap requires retransmitting the snapshot; the database event log provides ordered server-side catch-up. Browsers still reconnect with a full snapshot rather than requesting historical patches.

## 003 — Separate server state from local UI state

Status: implemented.

TanStack Query owns the API snapshot. React state owns filters and view preferences. The watchlist lives in localStorage, with malformed and unavailable storage handled without blocking the app. The shared pure model makes filtering, bid application and snapshot ordering testable without a browser.

Trade-off: a watchlist is device-local, not an account-synced preference.

## 004 — Single application first

Status: implemented.

A modular SPA and small Node HTTP service keep the initial system understandable. The default mode has no external dependencies; optional persistence supports a concrete transaction and durability requirement. A separately deployable feature becomes a compelling candidate for Module Federation only when independent ownership or release cadence supports it.

## 005 — Demo limits

The API binds to loopback, supports optional PostgreSQL persistence, caps concurrent streams at 100, exposes a simulated bid mutation, and applies basic response headers. It initially had no authentication; optional protected mode is documented in ADR 010. There are no payments, real data or public deployment. No security or performance certification is implied.


## 006 — Virtualization with a paginated alternative

Status: implemented.

Use native table markup for 24-item views. When more than 50 listings match, window the rendered rows using TanStack Virtual by default. The table exposes logical row counts and row indices; users can choose a 50-row paged table instead. This alternative preserves straightforward sequential keyboard navigation and avoids reliance on how every assistive technology handles virtualized tables.

Trade-off: live sorting can move a record while browsing, and virtualization does not remove the cost of fetching or sorting data. Server-side pagination, explicit sort-freeze behavior and more extensive accessibility testing are future work.

## 007 — Component catalog and budget

Status: implemented.

Metric, connection status and listing table are reusable typed components with eight Storybook stories. The static catalog is built in CI along with axe WCAG 2/2.1 A/AA checks and production bundle budgets. Automated axe results cover only the tested states and cannot certify overall WCAG conformance; manual and additional browser testing remain necessary.


## 008 — Durable transaction and notification

Status: implemented.

PostgreSQL is authoritative in persistent mode. A market-row lock serializes writers within each dataset. Validate amount and auction expiry inside the transaction, persist the updated listing and revision with the bid event, then commit. The request ID is unique per dataset and a retry with the same payload returns the original event; conflicting reuse is rejected. A repeatable-read snapshot prevents inconsistent listing and revision reads. Seed initialization is protected by a transaction advisory lock.

Redis is an acceleration layer, not a source of truth. Each gateway polls durable events after its cursor and additionally wakes on a Redis signal. Notifications may be lost or duplicated without invalidating committed data. SSE streams track client revisions and reconnect on gaps. The memory store preserves the no-infrastructure demo, with a bounded event log and 10,000 retained request IDs.

Trade-offs: a per-dataset lock limits write throughput; the database event log needs a retention policy and migration strategy before production use. Redis channels are not authenticated by the application; network isolation and credentials are a deployment concern. Expired demo auctions are not automatically reopened. Optional local role authentication was added later (ADR 010); do not expose this API publicly as-is.

## 009 — Runtime federation for the activity feature

Status: implemented.

Use the Vite Module Federation plugin to produce an independent activity artifact consumed by the host's lazy import. The event list and connection status arrive through a versioned props contract. The host owns the QueryClient and SSE lifecycle, and the remote owns presentation state only. Declare React and React DOM as shared singletons. An eight-second loading timeout, contract version check and feature-specific error boundary switch to a local activity feed if loading or rendering fails.

Alternatives: retain a modular monolith (less runtime overhead, no independent artifact); extract a package (build-time integration, still requires host rebuild); iframe (stronger isolation, more complex theming and coordination). Federation demonstrates compatible feature replacement at an existing remote URL with no host rebuild. This is an architecture experiment, not a claim that an independent team or production release pipeline exists.

Trade-off: runtime dependency negotiation, extra chunks, version coordination and a larger bundle budget. The shell provides common styles and executes trusted remote code in the same page. See [microfrontend design](microfrontends.md) for rollout and fallback.

## 010 — Opt-in protected demo mode

Status: implemented.

Preserve an unauthenticated loopback demo for reviewers. In required mode issue short-lived signed JWTs in HttpOnly SameSite Strict cookies using jose; enforce role capabilities for each protected API call, check exact Origin on mutations, and gate metrics to operators. The cookie avoids exposing session tokens in JavaScript or requiring custom EventSource headers. Role-scoped idempotency IDs and an additive actor column attribute committed events without changing public DTOs.

Alternatives: external OIDC provider (more representative identity integration but requires provisioned accounts and infrastructure); opaque server sessions (central revocation but shared session storage); localStorage bearer tokens (exposes token to page script and complicates native SSE). Shared demo role keys are intentionally not individual identity. Stateless logout clears browser session and closes local SSE, not all copies of the JWT. See [security model](security.md).

## 011 — Observable gateway with opt-in export

Status: implemented.

Generate request IDs, structured request and audit logs, normalized route labels, duration histograms, bid outcome counters and a stream gauge. Readiness checks durable storage and reports optional Redis degradation separately. Measure SSE handshake rather than long-lived response completion. Manual OpenTelemetry spans cover HTTP and bid operations, with export only when an explicit OTLP receiver is configured. This keeps the default demo local and cost-free while testing real trace propagation.

Trade-off: metrics reset per process; no deployed collector, dashboards or alerts. Manual instrumentation doesn't claim automatic database or Redis spans. See [observability](observability.md).

## 012 — Device-local named views and pending bid intent

Status: implemented.

Version and bound saved workspace preferences separately from server data. Render optional table columns structurally and retain mandatory listing, watch, price and close controls; reset virtualizer state when density or columns change. Native disclosure and fieldset controls are preferred to a custom grid menu.

Display speculative bid intent separately from confirmed prices. Only a validated HTTP response or ordered SSE patch can update the authoritative cache. If a request is rejected, remove pending state rather than restoring an old cache snapshot that could overwrite newer SSE updates. See [frontend workspace](frontend-workspace.md).

Trade-off: device-local views are not account synced; only two secondary columns are configurable. A pending bid is immediately visible but is not treated as a confirmed financial event.

## 013 — Bounded benchmark and disposable fault injection

Status: implemented.

Measure the real API over loopback with fixed concurrency, explicit sample counts and separate expected business conflicts. Preserve security limits and use correctness gates rather than arbitrary CI latency thresholds. Run fault scenarios only against the dedicated CI services; inspect readiness, liveness, persistence and cross-gateway polling. Store repeatable JSON and Markdown results with environment metadata. See [reliability methodology](reliability.md).

Trade-off: closed-loop samples and variable runner hardware cannot establish sustained capacity or real-world service objectives. Browser laboratory metrics and screenshots are evidence, not field Core Web Vitals or automated visual diff certification.
