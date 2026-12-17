# Development and local operations

[Documentation home](../README.md#documentation)

## Prerequisites

- Node.js 24 or newer and npm
- Chromium for E2E tests (`npx playwright install chromium`)
- Docker and Compose only for persistent mode
- Free loopback ports 5173/4174 (app), 6006 (Storybook), 5432/6379 (optional infrastructure)

## Commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Deterministic dependency install |
| `npm run dev` | Build activity remote, start Vite and API |
| `npm run build` | Type-check, build both independent UI artifacts |
| `npm run build:host` | Rebuild host only |
| `npm run build:activity` | Rebuild activity remote only |
| `npm start` | Serve built UI, remote and API on loopback |
| `npm run storybook` | Component catalog |
| `npm run build:storybook` | Static catalog |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm test` / `npm run test:e2e` | Node and browser tests |
| `npm run check:docs` | Verify local documentation links and heading anchors |
| `npm run check:budget` | Enforce compressed build size budgets |

During development, rebuild the activity artifact with `npm run build:activity` after changing remote code and reload the shell. The default dev command does not watch remote sources after the initial build.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `AUTH_MODE` | demo | Set required to enable local role authentication |
| `AUTH_SESSION_SECRET` | unset | Unique 32+ byte session signing secret (required mode) |
| `AUTH_VIEWER_KEY`, `AUTH_BIDDER_KEY`, `AUTH_OPERATOR_KEY` | unset | Distinct 24+ byte role keys (required mode) |
| `AUTH_ORIGIN` | local API and Vite origins | Exact allowed POST origin; required mode rejects missing Origin |
| `AUTH_COOKIE_SECURE` | inferred for HTTPS | Set 1 to require Secure cookie |
| `AUTH_SESSION_TTL_SECONDS` | 900 | Session lifetime, 60–86400 seconds |
| `ACTIVITY_TRUSTED_ORIGIN` | unset | Optional exact HTTPS CSP asset origin |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | unset | Opt-in OTLP HTTP trace URL |
| `LOG_LEVEL` | default logging | Set silent to suppress application structured logs (not infrastructure errors) |
| `PORT` | 4174 | Node HTTP port (Vite development proxy expects 4174) |
| `DATABASE_URL` | unset | Optional PostgreSQL connection URL; disables memory store |
| `REDIS_URL` | unset | Optional Redis notification URL; requires database mode |
| `SIMULATE_BIDS` | 1 for memory, 0 for database | Set 0/1 to explicitly disable/enable generator |
| `ACTIVITY_DIST_DIR` | dist-activity | Remote static artifact directory, resolved from process cwd |
| `VITE_ACTIVITY_REMOTE_URL` | /remotes/activity/remoteEntry.js | Host build-time remote entry; set in process environment |
| `TEST_DATABASE_URL` | unset | Dedicated test database; enables PostgreSQL tests |
| `TEST_REDIS_URL` | unset | Dedicated Redis test URL; enables pub/sub test |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | unset | Optional installed Chromium executable override |

## Protected demo and operational signals

See [security setup](security.md#running-protected-mode) for generating disposable role keys, and [observability](observability.md) for health, metrics, trace export and troubleshooting.

## Database demo

```bash
docker compose up -d --wait
export DATABASE_URL=postgresql://marketpulse:marketpulse_dev@127.0.0.1:5432/marketpulse
export REDIS_URL=redis://127.0.0.1:6379
npm run dev
```

PostgreSQL seeds only on first initialization; Redis is not required for durability. To run the simulator on persistent data, set `SIMULATE_BIDS=1`. Auctions have synthetic wall-clock expiration and do not automatically reopen. Stop containers without deleting data using `docker compose down`.

**Destructive reset (demo data only):** Stop the app and run `docker compose down -v`, then start Compose and the application again. This removes the project database volume and all stored synthetic bids. Do not run against unrelated data.

Integration tests mutate synthetic listings. Use a dedicated disposable database, not your regular persistent demo database. CI provisions disposable PostgreSQL and Redis services.

## Troubleshooting

| Symptom | Diagnose / action |
| --- | --- |
| Host not loading | Check API/Vite process output and port availability |
| Activity panel shows local fallback | Confirm remote URL returns JavaScript and `dist-activity/remoteEntry.js` exists; rebuild remote and reload |
| Standalone activity preview not found | Build remote, start API and visit `/remotes/activity/` including the trailing slash |
| API returns 503 in persistent mode | Verify DB connectivity and Compose health with `docker compose ps` |
| Redis unavailable | Committed events still catch up through database polling; check logs and Redis health |
| Bid rejected with 409 | Refresh price and verify auction still open; use a new request ID for a different amount |
| No live bids in database mode | This mode defaults to no simulator; submit a bid or set `SIMULATE_BIDS=1` |
| Browser test cannot launch | Install Chromium with Playwright and required native packages |
| Expired listings after a long-running persistent demo | Reset the local synthetic database if you intend to erase its bid history |

## Repository map

```text
.github/workflows/       CI validation, audit, persistence jobs
.storybook/              isolated component catalog configuration
docs/                    design, API, development and test documentation
remotes/activity/        independent activity Vite configuration and UI
scripts/                 development orchestration and artifact budget checks
server/                  HTTP gateway, memory store, PostgreSQL, Redis
shared/                  pure market model and remote props contract
src/                     host shell, features, cache and components
tests/                   model, API and infrastructure integration tests
e2e/                     Playwright browser regressions
```
