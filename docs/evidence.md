# Evidence archive

[Documentation home](../README.md#documentation)

These unmodified screenshots and raw JSON reports were retrieved from GitHub Actions artifacts for the Phase 8 implementation on December 17, 2026. The screenshot footer displays the earlier UI version, not a fabricated v1.0 rendering. All data is synthetic.

## Reference artifacts

| Artifact | Contents |
| --- | --- |
| [Desktop capture](evidence/desktop.png) | 1,200 records, virtual table and activity panel |
| [Mobile capture](evidence/mobile.png) | 390px viewport, filtered inventory and stacked charts |
| [Browser lab JSON](evidence/browser.json) | Early render observations, virtual row count, filter action and overflow |
| [Memory benchmark JSON](evidence/memory.json) | Percentiles, status counts and environment |
| [PostgreSQL benchmark JSON](evidence/postgres.json) | Same plus persistent recovery assertions |

Browser capture source: GitHub artifact browser-performance-evidence (ID 17171307876). Benchmark recording source: reliability-benchmark-results (ID 17172600079); its contents match the logged measurements in benchmark job 154730320304. Timings in the subsequent CI rerun differ, as expected for small samples on shared CI hardware. The archive preserves the downloaded bytes rather than selecting the faster run. Artifacts on GitHub expire; the committed copies retain the evidence. See [reliability methodology](reliability.md).

## Selected archived measurements

| Scenario | Memory P95 | PostgreSQL P95 | Samples per mode |
| --- | ---: | ---: | ---: |
| Standard snapshot | 14.37 ms | 33.30 ms | 60 |
| 1,200-record snapshot | 28.68 ms | 46.42 ms | 60 |
| Same-price contention | 16.77 ms | 38.18 ms | 12 |
| Distinct listing bids | 5.67 ms | 25.66 ms | 12 |
| Initial SSE snapshot | 3.59 ms | 38.36 ms | 8 |
| SSE bid observed | 1.93 ms | 6.11 ms | 8 |

The archived PostgreSQL run reports 1 accepted / 11 conflicting same-price bids, 12 independent accepted bids, eight successful subscriber observations, polling during Redis outage, PostgreSQL readiness failure/recovery, and restart durability. The single Redis-outage delivery observation was 531.84 ms; it is not a distribution or guarantee.

The captured browser run mounted **14 of 1,200 rows**, observed LCP **128 ms** within the early observation window and measured the automated filter action plus assertion at **53.78 ms**. It reports no horizontal *page* overflow at 390px (the table itself is horizontally scrollable). The layout-shift sum is not session-window CLS; LCP is not field LCP, and the automation duration is not INP. No Lighthouse score or visual baseline was produced.

## Screenshots

![Desktop large marketplace view](evidence/desktop.png)

![Mobile filtered marketplace view](evidence/mobile.png)

## Reproduce

Run `npm run benchmark`, or use the [reliability workflow](../.github/workflows/reliability.yml) for disposal and recovery of real local service containers. Run the [browser test](../e2e/performance.spec.ts) using `npm run test:e2e` after building. See [verification](verification.md).

Reference evidence is a bounded historical recording, not a guarantee that later builds or hardware produce identical measurements.
