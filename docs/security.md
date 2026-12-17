# Security model and threat assessment

[Documentation home](../README.md#documentation)

## Scope

MarketPulse is a synthetic local engineering demo, not a production exchange. The server binds to loopback. Default mode preserves the original no-account workflow. Opt-in protected mode demonstrates server-enforced role permissions, signed sessions, origin validation, bounded request limits, security headers and bid audit attribution.

These controls are intentionally not presented as a complete identity provider or security certification.

## Authentication and authorization

![Actual MarketPulse protected sign-in screen with an empty access key field](protected-sign-in.jpg)

```mermaid
sequenceDiagram
    participant B as Browser
    participant G as Gateway
    participant S as Session verifier
    participant DB as Store
    B->>G: POST /api/login (role + access key)
    G->>G: Validate Origin and login rate
    G->>S: Verify configured role key
    S-->>B: HttpOnly SameSite Strict signed cookie
    B->>G: GET /api/snapshot or /api/events
    G->>S: Verify signature, audience, issuer and expiry
    S-->>G: Authenticated role
    G-->>B: Snapshot or SSE
    B->>G: POST /api/bids (cookie + Origin)
    G->>S: Verify session and role capability
    alt Bidder or operator
        G->>DB: Commit role-scoped bid transaction
        DB-->>G: Committed patch
        G-->>B: 201 or replay 200
    else Viewer
        G-->>B: 403 forbidden
    end
```

| Capability | Viewer | Bidder | Operator |
| --- | :---: | :---: | :---: |
| Snapshot and live stream | Yes | Yes | Yes |
| Local watchlist and filtering | Yes | Yes | Yes |
| Submit simulated bids | No | Yes | Yes |
| Read operational metrics | No | No | Yes |

Public liveness/readiness endpoints expose only coarse status. Static shell/remote assets are public; protected data is served by authenticated API endpoints. The server checks authorization for every request regardless of UI visibility. The demo mode has no authentication and permits all demo actions.

## Credential and session design

- Each role has one separately configured high-entropy access key; these are shared demo role credentials, not individual accounts.
- The server uses timing-safe comparison after hashing the candidate and configured role key to fixed-length digests. No role keys or tokens are included in logs.
- JWTs are signed with HS256 using the separate session secret and verified using a fixed algorithm, issuer, audience and mandatory claims. The expiry defaults to 15 minutes (configurable from 60 seconds to 24 hours).
- The session cookie is HttpOnly, SameSite=Strict, host-only and scoped to the application path. Secure is enabled for configured HTTPS origins or when explicitly selected.
- POST requests require a trusted Origin in protected mode. This complements SameSite; browsers cannot read a non-CORS protected API from another origin. Non-browser clients must supply the configured origin.
- The session endpoint returns the current role and expiry, not a raw token. The UI never stores credentials or tokens in localStorage. Logout clears the browser cookie, closes that session's open streams in the local process and clears the market cache in the browser.
- Stateless tokens are not centrally revoked: an already copied token can remain valid until expiry. Rotate the signing secret across all instances to invalidate existing sessions; changing a role key alone affects future login only. A production identity provider, individual accounts, MFA, refresh/revocation and secure secret management are future work.

SSE authorization is checked at connection, and accepted streams close at session expiry. The signed cookie is transmitted automatically to the same-origin EventSource. The host refreshes session state periodically, on focus and on 401 from market mutations/reads.

## Threat model

| Threat | Mitigation implemented | Residual risk |
| --- | --- | --- |
| Unauthorized bid or metrics access | Required-mode signed session and backend role check | Shared roles do not identify individuals |
| Tampered/expired session | Library verifies signature and required claims | Copied valid tokens survive until expiry |
| CSRF / hostile Origin | Exact configured Origin checks for POST plus strict cookie | Reverse-proxy origin must be configured correctly |
| Credential guessing | Fixed-window login limit of 10 per peer address/minute, constant-length comparison | Distributed clients and shared role secrets require edge controls |
| Request abuse | Bounded rate buckets, maximum 4 KiB JSON body, HTTP header/body timeouts, global 100-stream cap | No distributed limiter; public deployment needs upstream controls |
| Log injection / secret leakage | Generated request IDs, fixed route/method labels, no raw URL, cookie, body, IP or credential values | External log collection and access policy not provisioned |
| XSS / malicious remote | CSP defaults to same-origin scripts/connections, optional explicit HTTPS remote origin, no frame embedding | Trusted remote executes with host privileges; inline styles allowed for charts/table layout |
| Duplicate bid request | Role-scoped idempotency digest and store transaction | Same role shares an idempotency namespace; memory window bounded |
| Audit tampering | PostgreSQL stores role actor with original committed event | Not tamper-evident or immutable against DB administrators |
| Dependency vulnerabilities | CI dependency audit | Not a security assessment; runtime/config vulnerabilities remain possible |

The gateway ignores forwarded IP headers instead of trusting spoofable addresses. A reverse proxy would appear as one peer; configure edge rate controls and trusted proxy policy before a public deployment. Limits are process-local, not shared Redis limits.

## Running protected mode

Use only disposable local credentials. Example for a POSIX shell with Node installed:

```bash
export AUTH_MODE=required
export AUTH_SESSION_SECRET="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
export AUTH_VIEWER_KEY="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
export AUTH_BIDDER_KEY="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
export AUTH_OPERATOR_KEY="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
npm run dev
```

Use the role key from your own environment to sign in at http://127.0.0.1:5173. **Do not commit or publish the generated keys.** Stop the process and unset the variables to return to demo mode. Protected mode fails startup if required secrets are missing, too short or reused.

A non-loopback configured Origin requires Secure cookies and HTTPS; TLS termination, HSTS and ingress security are not implemented here. The Node API continues to bind to loopback.

## Further reading

- [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [jose JWT verification library](https://github.com/panva/jose)
- [Operational telemetry](observability.md)
