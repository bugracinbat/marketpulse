# Architecture decisions

## 001 — SSE instead of WebSocket

Status: implemented.

The application is currently read-only from the server's perspective. User watchlist actions are local. Server-to-client updates are one-directional, so an EventSource connection is sufficient. Browsers handle reconnect attempts and the server sends a fresh snapshot immediately on connect.

Trade-off: SSE is not intended for bid submission. If authenticated, bidirectional workflows are added, use ordinary validated HTTP mutations and reassess WebSocket only when the transport requirements justify it.

## 002 — Versioned full snapshots

Status: implemented.

The small synthetic inventory is 24 listings. Each stream message contains a complete snapshot with a monotonically increasing revision. The client drops duplicate and stale revisions and validates incoming messages. Reconnection and pausing are simple because the next snapshot replaces missed state.

Trade-off: full snapshots scale poorly for large inventories; use sequence-numbered deltas with a bounded replay buffer and periodic snapshots after measuring network and memory costs. A multi-process deployment would need a durable revision source or explicit server epoch.

## 003 — Separate server state from local UI state

Status: implemented.

TanStack Query owns the API snapshot. React state owns filters and view preferences. The watchlist lives in localStorage, with malformed and unavailable storage handled without blocking the app. The shared pure model makes filtering, bid application and snapshot ordering testable without a browser.

Trade-off: a watchlist is device-local, not an account-synced preference.

## 004 — Single application first

Status: implemented.

A modular SPA and small Node HTTP service keep the initial system understandable. No fake microfrontend boundaries, external databases, or cloud dependencies are added just for keywords. A separately deployable feature becomes a compelling candidate for Module Federation only when independent ownership or release cadence supports it.

## 005 — Demo limits

The API binds to loopback, uses an in-memory simulation, caps concurrent streams at 100, rejects non-GET requests, and applies basic response headers. It intentionally has no authentication, user bids, payments, real data, or external integrations. No security or performance certification is implied.
