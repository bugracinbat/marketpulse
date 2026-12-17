# Observability and operational runbook

[Documentation home](../README.md#documentation)

## Signals

```mermaid
flowchart LR
  U["Browser"] -->|"HTTP / SSE"| A["Node gateway"]
  A -->|"Request ID in response + JSON log"| L["stdout logs"]
  A -->|"Counters + duration histogram + stream gauge"| M["/metrics"]
  A -->|"Optional OpenTelemetry spans"| T["OTLP HTTP receiver"]
  P["Health probe"] --> H["/health/live and /health/ready"]
  H --> A
  A --> D[("PostgreSQL / Redis status")]
```

### Health endpoints

| Endpoint | Success | Failure |
| --- | --- | --- |
| GET /health/live | 200, process is serving requests | Not reachable when gateway is down |
| GET /health/ready | 200, storage reachable; reports optional Redis as degraded if unavailable | 503 if storage check fails |

Redis is optional and readiness remains 200 when Redis is degraded because database polling provides catch-up. Readiness uses a database query with pool/query timeouts; it does not prove every dependency or bid flow is healthy.

```bash
curl -s http://127.0.0.1:4174/health/live
curl -s http://127.0.0.1:4174/health/ready
```

### Request correlation and audit logs

Every routed request receives a server-generated UUID via `X-Request-Id`. Logs are JSON lines on stdout, except the startup banner and infrastructure error output. No raw URL query, token, request body, access key or client IP is recorded. Known API routes have bounded labels; unknown routes are grouped.

Example (illustrative):

```json
{"time":"2026-12-17T20:00:00.000Z","event":"http.request","requestId":"700668f8-c033-4f52-a70a-6c9ea9c68770","method":"POST","route":"/api/bids","status":201,"durationMs":4}
```

Successful bid/replay audit messages record request ID, synthetic listing, dataset, actor role, revision and outcome. Rejected bid requests record request ID and status. The PostgreSQL event table records the original actor role in the same transaction as the committed event; the idempotent replay does not create another event. The additive migration preserves existing rows (default actor: demo). Logs are diagnostic, not a durable tamper-evident audit service.

### Metrics

`GET /metrics` returns Prometheus text exposition format. In protected mode it requires an operator session; the operator UI links to it. Default demo mode allows reading it without a session.

```bash
curl -s http://127.0.0.1:4174/metrics
```

| Metric | Type | Labels / meaning |
| --- | --- | --- |
| marketpulse_http_requests_total | Counter | Method, normalized route, status |
| marketpulse_http_request_duration_seconds | Histogram | Same labels; seconds; SSE records handshake only |
| marketpulse_bid_requests_total | Counter | accepted, replayed, rejected (HTTP requests, not synthetic generator activity) |
| marketpulse_sse_connections | Gauge | Current active SSE connection count |

All metrics are in-process and reset when the gateway restarts. The current endpoint is a scrape surface; Prometheus, Grafana, alert policies and dashboards are not provisioned. In protected mode, a production scraper would need a dedicated service credential rather than a shared human role cookie.

Example exploratory PromQL if a scraper is configured externally:
```promql
sum(rate(marketpulse_http_requests_total{status=~"5.."}[5m]))
histogram_quantile(0.95, sum by (le, route) (rate(marketpulse_http_request_duration_seconds_bucket[5m])))
marketpulse_sse_connections
```

### Distributed traces

The gateway uses OpenTelemetry JS with a manually instrumented HTTP span and nested bid-operation span. W3C trace context can be extracted from incoming headers. Logs include a trace ID when tracing is enabled. Async context propagation links the bid span to its request. No auto-instrumented PostgreSQL or Redis spans are claimed in this release.

Tracing is off by default. To send traces to a receiver **you have provisioned**:

```bash
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://127.0.0.1:4318/v1/traces npm start
```

The OTLP HTTP exporter batches completed spans and flushes on graceful shutdown. The automated test starts a local HTTP receiver and verifies that an actual exported bid span has the HTTP span as its parent. No paid telemetry service or remote collection endpoint is configured by the project.

## Local incident guide

| Symptom | Inspect | Action |
| --- | --- | --- |
| 401 response | /api/session, request ID and session expiry | Sign in again with a valid role key |
| 403 response | Role, origin configuration, audit logs | Use authorized role and exact origin; do not bypass controls |
| 429 response | Retry-After and request counters | Wait for rate window; lower request volume |
| 503 readiness | Docker health, DB process and storage logs | Restore database connectivity before serving more traffic |
| Redis degraded | /health/ready and Redis error logs | Restore Redis; database polling continues to deliver committed patches |
| Missing live activity | SSE gauge, response status, remote artifact requests | Check browser connection and remote fallback; reload after recovery |
| Increasing 5xx or latency | Rate and histogram; correlate request ID and trace | Inspect dependency health and slow operations; no production SLA inferred |
| Missing traces | Collector URL, receiver logs, graceful shutdown | Verify receiver; keep external telemetry opt-in |

## Boundaries

Metrics and traces deliberately omit role credentials, authorization headers, cookie contents and raw request payloads. Observability does not establish production uptime, load capacity or security compliance. Future phases can add collector/Prometheus deployment, persistence-backed audit trails, service-level objectives, alerts and reproducible load experiments.

Reference: [OpenTelemetry JavaScript exporters](https://opentelemetry.io/docs/languages/js/exporters/).
