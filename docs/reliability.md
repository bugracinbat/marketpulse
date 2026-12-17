# Reliability and measurement

[Documentation home](../README.md#documentation)

## Run the experiments

```bash
npm ci
npm run benchmark
```

The runner starts its own loopback gateway(s), disables simulated background bidding, uses fixed bounded workloads, closes every SSE stream and stops its child processes. No build is required for HTTP API benchmarks. Results are written to ignored benchmark-results/ files (JSON and Markdown). Never point a performance test at an actual production service. The script does not accept an arbitrary server URL or disable application rate limits.

For the persistent scenario, provide a **disposable** PostgreSQL database named marketpulse_benchmark on 127.0.0.1 and optional loopback Redis, then set BENCH_DATABASE_URL and BENCH_REDIS_URL. The script refuses other hosts/database names and modifies synthetic records. Create a fresh database for repeatable trials. Fault injection is only enabled inside GitHub Actions with the actual IDs of that job's dedicated service containers.

## Workload and assertions

| Scenario | Workload | Correctness gate |
| --- | --- | --- |
| Standard snapshots | 60 requests, 6 concurrent | All 200; 24 valid records each |
| Large snapshots | 60 requests, 6 concurrent | All 200; 1,200 valid records each |
| Same-price contention | 12 competing requests | Exactly 1 commit, 11 expected 409s; replay returns original commit; only one increment |
| Independent bids | 12 requests, 6 concurrent | All 201 and validated patches |
| SSE fanout | 8 simultaneous subscriptions | Every subscriber sees committed patch; reconnect snapshot has committed revision and price |
| Redis outage (CI) | Stop/restart disposable Redis | Readiness degraded, second gateway receives commit through polling, then readiness restores |
| PostgreSQL outage (CI) | Stop/restart disposable PostgreSQL | Readiness 503, liveness 200, snapshot 503, subsequent readiness 200 |
| Gateway restart (persistent) | Stop and recreate primary | Snapshot preserved; previous request ID replays |

In PostgreSQL mode the observer is a separate gateway, using an independently configured database pool and Redis clients. Memory mode observes one process. In both cases startup, warm-up and fault injection are separate from steady synthetic scenarios. Each gateway rate-limits requests by socket address; the fixed workload is deliberately below the limit. The benchmark does not bypass limits or demonstrate maximum throughput.

## Interpreting measurements

Each sampled HTTP duration includes request, response and JSON parsing. Use nearest-rank percentiles over the observed sample, and report P50, P95, P99, max, sample count, status distribution and closed-loop operations per second. A 409 in the competition experiment is expected business behavior, not an availability failure. SSE delivery duration starts immediately before the bid request and ends when a client consumes the matching patch after the response, so it includes caller processing and is not pure server fanout latency. Small sample sizes (8 or 12) make P99 effectively the maximum. Redis polling outage reports a single observation, not a latency distribution.

Results record Node version, CPU model/logical cores, OS, mode and workload. GitHub Actions runners vary; repeat multiple runs on equivalent hardware before interpreting differences. Use the generated [workflow](../.github/workflows/reliability.yml) artifact and job summary for timings. There is no production performance claim or confidence interval.

## Frontend lab evidence

The existing CI Playwright suite records initial navigation, DOMContentLoaded, observed LCP and layout-shift sum from the early rendering window, browser automation time to filter a 1,200-record view, mounted row count and mobile overflow. It captures desktop and mobile screenshots as CI artifacts. A browser test verifies bounded rendered rows and page width rather than enforcing flaky wall-clock thresholds. The reported layout-shift sum is not session-window CLS, observed LCP is not final field LCP, and the filter action is not INP. No Lighthouse score, visual diff baseline, or field CWV is claimed. Compare screenshots manually until a reviewed baseline is added.

## Proposed service objectives (not measured SLOs)

| Signal | Candidate target | Next evidence needed |
| --- | --- | --- |
| Read API availability | 99.9% successful valid reads | Long-running external probes and incident classification |
| Snapshot latency | P95 below 250 ms on defined workload | Repeated environment-controlled load profiles |
| SSE recovery | Committed state restored within 5 seconds after transient connectivity loss | Browser and network fault matrix |
| Bid durability | No duplicate accepted commit for a retried request ID | Persistent failover, schema migration and backup restore tests |

These are engineering discussion targets, not guarantees. No production traffic, deployed alerting, regional failover, long-duration soak, resource saturation testing or error-budget observations exist. See [observability](observability.md) for available gateway metrics and operational procedures.
