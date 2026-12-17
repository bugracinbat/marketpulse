# System design

[Documentation home](../README.md#documentation)

## Goals and non-goals

- Demonstrate a large, live marketplace UI without exposing user or employer data.
- Keep one authoritative market cache at the browser boundary.
- Support atomic, idempotent bid writes and recover missed messages across gateways.
- Isolate a feature with a genuine independently built remote while preserving the host when that feature fails.
- Keep a no-infrastructure path for reviewers.

This is not a live auction exchange. There are no individual accounts, payments, externally exposed endpoints, real customer data, availability commitments or production traffic claims.

## Ownership boundaries

| Layer | Owns | Does not own |
| --- | --- | --- |
| Host shell (`src/`) | Layout, selected dataset, filters, watchlist, bid UI, QueryClient, SSE lifecycle | Database consistency, remote presentation state |
| Activity remote (`remotes/activity/`) | Recent bid presentation and expand/collapse | Fetching market data, direct API state mutation |
| Shared pure model (`shared/`) | DTOs, model invariants, selectors, patch application, props contract | Browser/network/database I/O |
| HTTP gateway (`server/index.ts`) | Authentication, role permissions, rate limits, telemetry, validation boundary, snapshot/SSE transport, polling, simulation schedule | Durable consistency |
| Store interface (`server/store.ts`) | Contract for snapshot, bid and event catch-up; memory implementation | UI state |
| PostgreSQL (`server/postgres.ts`) | Persistent market state and transaction log | Notification delivery |
| Redis (`server/fanout.ts`) | Optional inter-gateway wake-up messages | Durable storage or exactly-once delivery |

## Browser synchronization

```mermaid
sequenceDiagram
    participant UI as React shell
    participant Q as Query cache
    participant API as HTTP gateway
    participant R as Activity remote
    UI->>API: GET /api/snapshot?dataset=standard
    API-->>Q: Snapshot revision N
    UI->>API: GET /api/events?dataset=standard
    API-->>Q: Full snapshot on connect
    Q-->>UI: Validated cache
    UI-->>R: Typed event list and connection state
    API-->>Q: Bid patch N to N+1
    Note over Q: Validate schema and base revision; ignore stale events
    Q-->>UI: Apply patch preserving unchanged listing references
    UI-->>R: Updated props
    API-->>Q: Patch with revision gap
    Q->>API: Close and reconnect SSE
    API-->>Q: Fresh full snapshot
```

The revision is a monotonic safe integer within a dataset, not an assumption that every number is contiguous. The **baseRevision** link is the correctness check. Query cache keys include the dataset. Device-local watchlist state stays outside the server cache; listing IDs are shared between synthetic datasets.

## Data model

```mermaid
erDiagram
    MARKETS ||--o{ LISTINGS : contains
    MARKETS ||--o{ BID_EVENTS : versions
    LISTINGS ||--o{ BID_EVENTS : receives
    MARKETS {
      text dataset PK
      bigint revision
    }
    LISTINGS {
      text dataset PK,FK
      text id PK
      text title
      text category
      text seller
      integer price
      integer bids
      integer change
      bigint closes_at
    }
    BID_EVENTS {
      text dataset PK,FK
      text request_id PK
      text listing_id FK
      bigint revision
      jsonb patch
      text actor
    }
```

Revision is unique per dataset in the bid event table; the composite listing foreign key enforces dataset isolation. The seed runs inside a transaction protected by a PostgreSQL advisory transaction lock. Snapshots use a repeatable-read, read-only transaction, so market revision, listing states and recent events come from the same database view.

## Bid transaction

```mermaid
sequenceDiagram
    participant A as Browser A
    participant B as Browser B
    participant GW as Gateway
    participant DB as PostgreSQL
    participant Redis
    A->>GW: POST bid request A
    B->>GW: POST competing bid B
    GW->>DB: BEGIN + lock market row
    GW->>DB: Look up request ID and current listing
    GW->>DB: Validate expiry and amount
    GW->>DB: Update listing + revision; insert event
    GW->>DB: COMMIT
    GW-->>A: 201 + committed patch
    GW-)Redis: Publish dataset signal
    GW->>DB: Competing transaction acquires lock
    DB-->>GW: Updated current price
    GW-->>B: 409 if same or lower bid
    Note over GW,DB: Exact request replay returns original patch (200)
```

Locking the market row serializes revisions and writers within one dataset. This is simple and correct for the demo but is a potential write bottleneck. A more advanced system would need a different ordering strategy, contention benchmarks, and explicit per-auction consistency requirements.

## Multi-gateway delivery

Each gateway tracks its own dataset cursor and queries durable events in revision order. A Redis signal triggers catch-up immediately; a one-second poll also catches missed signals. Each client tracks its last revision. A client that cannot safely apply a patch is disconnected and reconnects for a fresh snapshot.

The database transaction is not coupled to a successful Redis publish. Delivery can be duplicated or delayed; browser patch logic rejects duplicates. This is **not** exactly-once transport. Memory mode uses a bounded 200-patch history and up to 10,000 request IDs; PostgreSQL event retention is currently unbounded.

## Failure model

| Failure | Expected behavior | Limitation |
| --- | --- | --- |
| SSE connection interrupted | EventSource reconnects; fresh snapshot replaces older data | Reconnect is eventual |
| Stale or invalid bid | Reject with 409/400; no mutation | Client must choose a new valid amount |
| Lost response after commit | Same request ID and amount can be retried | Memory idempotency expires when its bounded window is exceeded or process restarts |
| Redis unavailable | Poll durable events; no lost committed bids | Reduced delivery immediacy |
| PostgreSQL unavailable in persistent mode | Snapshot/mutation request fails; log catch-up error | No failover or migration service |
| Activity remote unavailable or incompatible | Local activity panel and rest of host remain operational | Full remote is restored by reload after recovery |
| Browser storage unavailable | Watchlist still usable for the current session | No account synchronization |

## Security and operational boundaries

The service defaults to loopback and uses synthetic data. Optional protected mode uses signed role sessions, exact Origin validation, bounded limits and security headers. Default demo mode is unauthenticated. Neither mode must be publicly exposed as-is. Local Compose credentials are demonstration values. The remote executes trusted JavaScript in the host origin, not a sandbox; an external HTTPS origin must be explicitly allowed. Production requires individual identity, revocation, edge limits, TLS, security review, retention and deployment policy. See [security model](security.md) and [observability](observability.md).
