# MarketPulse 1.0.0 — Portfolio milestone

MarketPulse is an original, AI-assisted engineering portfolio modeling a real-time auction console. Version 1.0.0 closes the initial nine-milestone roadmap; it does not represent a deployed production platform.

## Highlights

- React/TypeScript marketplace, large inventory virtualization and paged mode, named views, live activity and accessible native controls.
- Vite Module Federation activity feature with independent build, versioned contract and local fallback.
- Versioned SSE synchronization, validated bid intent and idempotent PostgreSQL transactions; optional Redis wake-up plus durable polling.
- Signed role-based demo sessions, request limits, security boundaries, health metrics and opt-in tracing.
- Non-root Docker runtime, Compose demo and an Azure Terraform reference blueprint with gated OIDC image publication.
- Repeatable benchmark, dependency fault recovery and browser verification; durable reference reports and screenshots.

## Release checklist

- Merge the portfolio PR, then verify all CI, Deployment checks and Reliability benchmarks are green for its main commit.
- Confirm package and lockfile versions match 1.0.0.
- Run **Prepare portfolio release** manually on main only, with confirmation DRAFT 1.0.0. It checks green push workflows for that exact commit and prepares a draft GitHub release; the owner can review and publish it independently. No release is prepared or published by a pull request.
- Pin the repository on the public GitHub profile from the profile customization UI; verify README and demo instructions as an unsigned visitor.

## Limitations

Synthetic data only. No public deployment, individual identity, distributed revocation/rate limits, production migration or retention pipeline, field Core Web Vitals, visual comparison baseline, production-scale load tests or SLA. The Azure blueprint has not provisioned paid services.

Read the [README](https://github.com/bugracinbat/marketpulse), [case study](https://github.com/bugracinbat/marketpulse/blob/main/docs/case-study.md), [evidence archive](https://github.com/bugracinbat/marketpulse/blob/main/docs/evidence.md) and [deployment guide](https://github.com/bugracinbat/marketpulse/blob/main/docs/deployment.md).
