# Reviewer and interview guide

[Documentation home](../README.md#documentation)

## One-minute introduction

MarketPulse is an AI-assisted portfolio project modeling a real-time auction operations console with synthetic data. It demonstrates a React/TypeScript host with version-aware SSE synchronization, a separately built activity microfrontend, a virtualized inventory with a paged alternative, and optional PostgreSQL transactions plus Redis fanout. Its engineering focus is correctness, performance, failure isolation and reproducible verification, not real trading or production scale.

## Demonstrate in five to ten minutes

| Time | Action | Evidence |
| --- | --- | --- |
| 0:00 | Start the default demo using the [quick start](../README.md#quick-start) | Works without accounts or cloud |
| 1:00 | Switch to 1,200 records, compare virtual/paged views; inspect row count | Mounted DOM remains bounded; accessible alternative |
| 2:00 | Save and apply a named view; place a synthetic bid | Local preferences separate from confirmed state |
| 3:00 | Pause/resume updates and block the activity remote | Reconnect and local fallback |
| 4:00 | Open [system design](system-design.md) and [case study](case-study.md) | Explain boundaries and trade-offs |
| 5:00 | Show [evidence archive](evidence.md) and CI results | Reproducible benchmark, durable commits, dependency failures |

Optional: run `docker compose --profile app up --build --wait` to demonstrate PostgreSQL/Redis state. Run `npm run benchmark` separately; it starts its own loopback gateway and does not require the app to be running.

## Questions worth rehearsing

- **Why SSE rather than WebSockets?** Server-to-client updates are one-directional; HTTP mutations already provide request/response, validation and idempotency. Reassess if bidirectional low-latency messaging is required.
- **If a patch is lost or duplicated?** Compare revisions; ignore already applied patches and reconnect for a complete snapshot on a gap. Explain why a timestamp-like revision is not necessarily contiguous.
- **Why not optimistic price updates?** Auctions have competing writers; a confirmed amount must come from the server. Display pending intent instead of restoring a potentially stale cached snapshot.
- **What happens during Redis downtime?** Redis is a notification mechanism, not durability. The gateway polls the database event log, and readiness distinguishes degraded fanout from unavailable storage.
- **What limits throughput?** Each dataset has a serialized writer lock; HTTP rate limits, connection counts, snapshot serialization, pool size and browser sorting all affect workloads. The benchmark deliberately does not saturate them.
- **Why federation?** It demonstrates separate build and runtime feature delivery with typed boundaries; the extra overhead is only worth it if independent ownership or release cadence justifies it.
- **What do the measured numbers prove?** Only the documented sample, fixture, environment and assertions. Never conflate lab duration with production response time or automated axe with certification.
- **How would you deploy and operate it?** Review Docker image, managed identity, Key Vault references, IP-restricted ingress, immutable digests and manual approvals in the [deployment guide](deployment.md). No paid deployment was performed.

## Portfolio presentation

Suggested GitHub project description: Real-time auction operations console | React, TypeScript, Module Federation, Node.js, PostgreSQL, Redis | SSE, accessibility and reliability benchmarks.

Suggested resume project entry (keep separate from employment): **MarketPulse — Engineering Portfolio Project.** AI-assisted real-time auction console exploring React/TypeScript microfrontends, authoritative SSE cache reconciliation, virtualized inventory, PostgreSQL transactional bidding and Redis failure recovery. Public code, documented trade-offs and repeatable CI benchmarks.

Before presenting it, independently reproduce the demo, trace the bid path in code, inspect a failing/recovery test and explain the architecture in your own words. Avoid implying production use, customers, commercial scale, or authorship beyond your actual contribution.
