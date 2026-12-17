# Architecture decisions

## 001 — SSE instead of WebSocket

Status: implemented.

The application is currently read-only from the server's perspective. User watchlist actions are local. Server-to-client updates are one-directional, so an EventSource connection is sufficient. Browsers handle reconnect attempts and the server sends a fresh snapshot immediately on connect.

Trade-off: SSE is not intended for bid submission. If authenticated, bidirectional workflows are added, use ordinary validated HTTP mutations and reassess WebSocket only when the transport requirements justify it.

## 002 — Versioned snapshots and bid patches

Status: implemented; supersedes broadcast-full-snapshot design in v0.1.

On connection, the server sends a complete snapshot. Subsequent bid events carry the base revision, next revision, updated listing and event. The browser validates patches, ignores stale/duplicate updates and reconnects for a new snapshot on gaps or malformed data. Unchanged listing references are preserved so memoized rows need not render again.

A deterministic 1,200-listing test measured 194,721 bytes for the full JSON snapshot vs 307 bytes for one patch, before transport framing/compression. This is a fixture-level payload comparison, not production throughput or latency.

Trade-off: a gap requires retransmitting the snapshot; a replay buffer and durable revision or explicit server epoch would be needed for multi-process deployments and high-volume streams.

## 003 — Separate server state from local UI state

Status: implemented.

TanStack Query owns the API snapshot. React state owns filters and view preferences. The watchlist lives in localStorage, with malformed and unavailable storage handled without blocking the app. The shared pure model makes filtering, bid application and snapshot ordering testable without a browser.

Trade-off: a watchlist is device-local, not an account-synced preference.

## 004 — Single application first

Status: implemented.

A modular SPA and small Node HTTP service keep the initial system understandable. No fake microfrontend boundaries, external databases, or cloud dependencies are added just for keywords. A separately deployable feature becomes a compelling candidate for Module Federation only when independent ownership or release cadence supports it.

## 005 — Demo limits

The API binds to loopback, uses an in-memory simulation, caps concurrent streams at 100, rejects non-GET requests, and applies basic response headers. It intentionally has no authentication, user bids, payments, real data, or external integrations. No security or performance certification is implied.


## 006 — Virtualization with a paginated alternative

Status: implemented.

Use native table markup for 24-item views. When more than 50 listings match, window the rendered rows using TanStack Virtual by default. The table exposes logical row counts and row indices; users can choose a 50-row paged table instead. This alternative preserves straightforward sequential keyboard navigation and avoids reliance on how every assistive technology handles virtualized tables.

Trade-off: live sorting can move a record while browsing, and virtualization does not remove the cost of fetching or sorting data. Server-side pagination, explicit sort-freeze behavior and more extensive accessibility testing are future work.

## 007 — Component catalog and budget

Status: implemented.

Metric, connection status and listing table are reusable typed components with eight Storybook stories. The static catalog is built in CI along with axe WCAG 2/2.1 A/AA checks and production bundle budgets. Automated axe results cover only the tested states and cannot certify overall WCAG conformance; manual and additional browser testing remain necessary.
