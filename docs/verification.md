# Verification and performance

[Documentation home](../README.md#documentation)

## Test strategy

| Layer | Tests / evidence | What is not proven |
| --- | --- | --- |
| Model | Seed invariants, filters, immutable bid updates, revision ordering, payload validation, gap handling | Production business rules |
| HTTP | Real snapshot and SSE frames, dataset restrictions and method handling | All adversarial or network conditions |
| Memory store | Validation, replay, stale amount rejection, isolation | Persistence across restart |
| PostgreSQL | Competing writers, idempotent replay, history across pools/restart, cross-gateway SSE | Production contention or failover |
| Redis | Signal to a different gateway; persistent job runs with real Redis | Exactly-once delivery |
| Browser | Search, keyboard, watchlist, pause/reconnect, large table views, bid submission, remote load/failure and isolated preview | All browsers or assistive technologies |
| Accessibility | axe WCAG 2/2.1 A/AA checks in tested dashboard/table states | WCAG conformance certification |
| Build | Strict TypeScript, lint, Storybook, independent artifacts and budgets | Production runtime SLA |
| Security | Required-mode HTTP and browser tests: roles, origins, tampered/expired tokens, rate limits, replay, logout and CSP-compatible remote | Production penetration test or certification |
| Observability | Live health/metrics, redacted audit logs and actual OTLP HTTP trace export with parent-child correlation | Deployed collector, full distributed tracing or SLOs |
| Dependency audit | npm high-severity gate | Complete application security |

GitHub Actions uses Ubuntu and Node 24 with read-only repository permissions. The persistence job runs PostgreSQL 16 and Redis 7 as disposable service containers. The ordinary local test suite skips infrastructure tests when their dedicated test URLs are absent. See [CI workflow](../.github/workflows/ci.yml) and [test files](../tests).

## Measured payload experiment

The deterministic large fixture contains 1,200 listings. The model test creates one full snapshot, commits one synthetic bid, and serializes both the snapshot and its resulting patch using JSON. It compares UTF-8 byte lengths.

| Message | Uncompressed JSON |
| --- | ---: |
| Full snapshot | 194,721 bytes |
| Incremental patch | 307 bytes |
| Reduction | 99.84% |

Reproduce with `node --test tests/market.test.ts` (or `npm test`). No network compression, framing, latency, rendering time or production workload is measured by this experiment.

## Rendered rows

The browser regression checks fewer than 40 data rows are mounted in virtual mode for 1,200 listings, scrolls near the end, and verifies a paged mode with 50 rows. This tests DOM bounding and reachable content, not milliseconds of rendering performance.

## Federation artifact budgets

Run `npm run build && npm run check:budget`. The script gzips every emitted JavaScript and CSS file per artifact, including entries and standalone preview fallbacks. It reports totals independently of lazy-load behavior.

| Artifact | JavaScript budget | CSS budget |
| --- | ---: | ---: |
| Host | 145 KiB | 15 KiB |
| Activity remote (including isolated preview) | 110 KiB | 15 KiB |

The initial federated build measured 138.18 KiB gzip JS for the host and 105.01 KiB for the activity artifact including its preview; CSS was 3.19 KiB per artifact. The protected-session UI measured 139.28 KiB gzip host JS and 3.37 KiB CSS; the remote remained 105.01 KiB JS and 3.37 KiB CSS. The protected-session UI adds a small amount of host JavaScript and shared styles; the existing per-artifact budgets remain in force. The previous non-federated host measured 96.09 KiB gzip JS (110 KiB budget). Federation introduces a runtime cost; this phase deliberately adjusts the host budget and adds a separate remote budget. Aggregate emitted artifact bytes are not the same as per-page transfer bytes: shared dependency negotiation, preview-only assets, lazy chunks and caches change the requested set. No faster initial navigation is claimed.

## Reproduce checks

```bash
npm ci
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

For infrastructure validation, provide dedicated disposable test DB/Redis URLs:
```bash
TEST_DATABASE_URL=postgresql://marketpulse:marketpulse_test@127.0.0.1:5432/marketpulse \\
TEST_REDIS_URL=redis://127.0.0.1:6379 node --test tests/bids.test.ts
```
The example assumes those test services have already been provisioned. Do not point tests at a database whose demo history you need to preserve.

### Future verification

- Browser network waterfall and actual transfer comparison with and without federation.
- Load-test concurrent bids, connection churn, and database contention against a reproducible workload.
- Test Redis outages and recovery, database failure and remote version drift.
- Manual keyboard/screen-reader and additional browser validation.

## Reliability benchmark suite

Run `npm run benchmark` for bounded synthetic HTTP, contention and SSE measurements. A dedicated CI job exercises persistent mode, Redis and PostgreSQL outages, and gateway restart against disposable services. The browser suite also captures lab observations and screenshots. See [reliability methodology](reliability.md) for sample counts, percentile definitions, safety boundaries and limitations. Timings are collected in workflow artifacts, not hardcoded into the test gate.
