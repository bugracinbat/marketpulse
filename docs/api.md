# HTTP and event API

[Documentation home](../README.md#documentation)

Base URL: `http://127.0.0.1:4174`. All routes are local demo endpoints. Default demo mode requires no authentication. Protected mode requires a valid role session for data endpoints; see [security model](security.md). There is no public-service contract.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/session` | Session mode, current role and expiry |
| POST | `/api/login` | Verify role/key and set signed HttpOnly cookie |
| POST | `/api/logout` | Clear cookie and close local session streams |
| GET | `/health/live`, `/health/ready` | Process and store health |
| GET | `/metrics` | Operator-only (protected mode) Prometheus metrics |
| GET | `/api/snapshot?dataset=standard` | Full market snapshot |
| GET | `/api/events?dataset=standard` | SSE snapshot + subsequent bid patches |
| POST | `/api/bids?dataset=standard` | Submit a validated simulated bid |

Dataset is optional; default `standard` contains 24 listings. `large` contains 1,200. Invalid dataset names return 400. Unknown API paths return 404 for GET; unsupported methods return 405. All routed responses include a generated X-Request-Id header. Error body formats vary between transport-level and mutation errors.

## Protected-mode requests

Use the [local role key setup](security.md#running-protected-mode). POST requires an exact allowed Origin, including login and logout. A same-origin browser supplies it automatically. The session-status response is `{required, role, expiresAt}` (role and expiry are null when signed out; demo role has no expiry). Login takes `{role, key}`; a successful response sets a signed cookie. Logout clears the cookie. Reads require any authenticated role; bidding requires bidder or operator; /metrics requires operator. The API returns 401 when a session is missing/invalid and 403 for insufficient permission or untrusted Origin. Limits return 429 and Retry-After.

For CLI requests in protected mode, use a cookie jar and explicitly send the configured Origin on POST. Never store real credentials in example commands or source control.

## Snapshot

```bash
curl -s 'http://127.0.0.1:4174/api/snapshot?dataset=standard'
```

```json
{
  "revision": 1760000000000,
  "listings": [
    {
      "id": "MP-1001",
      "title": "Studio monitor pair",
      "category": "Electronics",
      "seller": "Northline Supply",
      "price": 120,
      "bids": 3,
      "change": 0,
      "closesAt": 1760001020000
    }
  ],
  "events": []
}
```

Illustrative shortened response. The actual response includes all listings and up to 20 recent events; revisions and close times vary. Currency values are whole USD integers, timestamps are milliseconds since Unix epoch. This is not a real-money payment API.

## Submit a simulated bid

Use a new request ID for each intentional bid. Reuse it (and the exact amount/listing) if a network failure leaves the commit outcome unknown. Use a fresh ID when changing amount.

```bash
curl -i -X POST 'http://127.0.0.1:4174/api/bids?dataset=standard' \\
  -H 'Content-Type: application/json' \\
  -d '{"listingId":"MP-1001","amount":250,"requestId":"example-bid-001"}'
```

Amount must exceed the current bid. Check the current snapshot first; the example amount is not guaranteed to be accepted.

| Field | Validation |
| --- | --- |
| `listingId` | String matching MP- followed by four digits |
| `amount` | Safe integer from 1 to 1,000,000; must exceed current price |
| `requestId` | 8–100 ASCII letters, digits, underscores or hyphens |
| Body | JSON; maximum 4,096 bytes |

New bid: HTTP 201; exact replay: HTTP 200. The response is `{ "patch": BidPatch, "replayed": boolean }`. The committed patch contains the updated listing and one event. In protected mode the idempotency ID is scoped to the role and dataset; PostgreSQL stores the original role actor alongside the bid event.

| Status | Meaning |
| --- | --- |
| 400 | Invalid payload, invalid JSON or dataset |
| 401 | Missing/expired session in protected mode |
| 403 | Insufficient role permission or invalid Origin |
| 404 | Listing not found |
| 409 | Auction closed, stale/low bid or conflicting request ID reuse |
| 413 | Request body too large |
| 415 | Unsupported content type |
| 429 | Rate limit exceeded; check Retry-After |
| 503 | Store unavailable; retry the same request ID if outcome is unknown |

Bid errors return JSON like `{"error":"Bid must exceed the current price."}`. Invalid dataset and some transport errors use plain text. The browser form displays mutation errors and preserves a request ID across a same-amount retry.

## Server-sent events

```bash
curl -N 'http://127.0.0.1:4174/api/events?dataset=standard'
```

Headers include `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, and `X-Accel-Buffering: no`. The first data frame is a complete snapshot. Subsequent frames are bid patches. Heartbeat comments occur approximately every 15 seconds; the server recommends a 2-second reconnect delay.

Example patch (illustrative):

```text
id: 1760000001000
data: {"kind":"bid","baseRevision":1760000000000,"revision":1760000001000,"listing":{"id":"MP-1001","title":"Studio monitor pair","category":"Electronics","seller":"Northline Supply","price":130,"bids":4,"change":10,"closesAt":1760001020000},"event":{"id":1760000001000,"listingId":"MP-1001","title":"Studio monitor pair","amount":130,"at":1760000001000}}
```

The client validates the schema and rejects stale/duplicate revisions. If the base revision differs from the cached revision, it reconnects and obtains a fresh snapshot. The server does **not** expose replay via the browser's Last-Event-ID header; durable replay currently operates between gateways and the database. There is a 100 concurrent stream limit per gateway, with slow consumers disconnected.

## Source of truth

Canonical model types and validation are in [shared/market.ts](../shared/market.ts). Bid validation and store semantics are in [server/store.ts](../server/store.ts), HTTP routing in [server/index.ts](../server/index.ts). Examples above are for documentation, not a generated OpenAPI contract.
