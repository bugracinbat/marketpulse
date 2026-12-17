# Engineering case study — MarketPulse

[Documentation home](../README.md#documentation)

## Problem and scope

An auction operator needs to track potentially large, continuously changing inventory, inspect bid activity and submit a bid without losing the integrity of the current market. MarketPulse is a synthetic, AI-assisted engineering portfolio built to explore this problem without copying proprietary systems or using employer/customer data. It is not an actual trading platform.

The central engineering challenges are UI responsiveness, event ordering, transactional correctness, independently delivered frontend code, dependency failure and reproducibility. The default path uses in-memory synthetic state to make review cheap and immediate; optional PostgreSQL and Redis demonstrate durable and cross-gateway behaviors.

## Architecture and trade-offs

| Decision | Why it was chosen | Cost / alternative |
| --- | --- | --- |
| SSE plus HTTP POST | One-way event stream; native reconnect; preserve ordinary authenticated bid mutations | No bid submission over stream; WebSocket could serve genuinely bidirectional needs |
| Versioned snapshot plus patches | Ignore duplicates, identify gaps, keep references stable for untouched listings | Gap forces full snapshot; history replay protocol could reduce reconnect bandwidth |
| Native HTML table + virtualization | Bounded mounted rows and familiar semantics | Virtualized focus/navigation is imperfect; provide accessible paged mode |
| Query cache + local preferences | Separate authoritative state from filters, watchlist and saved views | Device-local preferences do not sync across accounts |
| Pending bid intent | Avoid rollback of stale cached price over newer SSE updates | UI cannot pretend an uncommitted bid won |
| PostgreSQL row lock + event log | One serialized commit per dataset, atomic event and revision, idempotent replay | Dataset-level lock limits throughput; partitioning and retention require measured justification |
| Redis notifications + polling | Fast wake-up without assuming notification delivery | Polling costs queries and can add up to roughly one interval plus processing; not exactly-once messaging |
| Federated activity remote | Exercise independent build artifact and runtime fallback | Added network/dependency coordination and larger emitted bundle; simple module might suffice for one team |
| Signed demo cookie + role keys | No JavaScript session token and server role gates | Not a production identity system; shared keys, no global revocation |
| Docker + Azure IaC | Repeatable artifact, explicit configuration, least-privilege blueprint | Actual deployment, networking, secrets and cost require separate approval |

See [architecture decision records](architecture.md) for the full rationale.

## Critical flow: a bid from click to second gateway

```mermaid
sequenceDiagram
    participant UI as Browser host
    participant A as Gateway A
    participant DB as PostgreSQL
    participant R as Redis
    participant B as Gateway B
    participant Other as Browser B
    UI->>UI: Display pending intent
    UI->>A: POST bid + request ID
    A->>DB: Lock dataset, validate, write bid/event/revision
    DB-->>A: Commit or replay
    A-->>UI: Validated committed patch
    A-->>R: Optional wake-up
    R-->>B: Notify dataset
    Note over B,DB: Periodic polling also runs without Redis
    B->>DB: Read durable patches after cursor
    DB-->>B: Ordered committed patches
    B-->>Other: SSE patch with base revision
    Other->>Other: Apply if base matches; reconnect if gap
```

The browser does not invent an event ID or restore a stale pre-request snapshot. Only a committed response or valid ordered SSE patch changes confirmed market state. A reconnect supplies a full snapshot and closes gaps.

## Evidence and results

The [evidence archive](evidence.md) contains unmodified browser screenshots and raw benchmark recordings. Phase 8 observed a 194,721-byte full snapshot vs 307-byte patch (uncompressed fixture serialization); 14 mounted data rows in a 1,200-row viewport; one winner and eleven expected conflicts in a simultaneous same-price test; eight SSE subscribers received committed updates. The persistent benchmarks exercised two gateways, Redis outage fallback, PostgreSQL outage readiness and restart durability.

These are controlled synthetic experiments on CI runners. They do not prove production latency, capacity, throughput, field web vitals, security certification or cloud reliability. The backend intentionally keeps rate limits and small bounded workloads on.

## What I would change before production

1. Replace shared demo role keys with individual external identity and real authorization/audit policy, distributed rate limits and revocation.
2. Design schema migrations, archival/retention, backup and restoration verification, bounded transaction contention and operational alerts.
3. Add repeated multi-environment latency/load/soak studies, multi-browser and manual accessibility review, visual baselines, security review and actual field instrumentation.
4. Review whether separate frontend delivery provides sufficient organizational benefit to justify federation; test remote version drift and atomic rollout.
5. Evaluate managed services, egress and monitoring costs before deployment; do not apply Terraform simply to demonstrate a portfolio.

## Discussion material

The most valuable interview conversations concern the alternatives and measured constraints, not the technology list. See [reviewer guide](reviewer-guide.md) for prompts and runnable paths. This project is separate from professional work; do not present it as an employer engagement or claim independent implementation of AI-assisted portions you cannot explain.
