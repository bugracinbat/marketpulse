# Contributing and review guide

This portfolio repository uses synthetic fixtures only. Keep changes understandable and testable; do not add employer code, customer records, credentials or real financial data.

## Workflow

1. Branch from current main and describe the problem in the PR.
2. Keep model changes pure where possible and preserve dataset isolation.
3. Update API or remote contracts and docs when externally observable behavior changes.
4. Run lint, type checking, tests, both builds, budget checks and browser tests.
5. For database/Redis work, run the infrastructure integration tests with disposable services.
6. Include evidence (test results, reproduction steps, screenshots when useful) and describe remaining limitations.

## Design review checklist

- Is data owned in one place? Does the remote receive props without introducing a second market cache?
- Are stale events, retries, expired auctions and conflicting bids handled?
- Is failure isolated? Does the host remain usable if the activity feature is unavailable?
- Are keyboard focus, accessible names, loading/error feedback and paginated navigation preserved?
- Are new dependencies justified? Are bundle-size and runtime costs measured rather than assumed?
- Does the change preserve the no-infrastructure demo and protected-mode permissions?
- Are logs, trace attributes and metric labels bounded and free of credentials?
- Are documentation examples aligned with actual commands and outcomes?

For technical detail, consult [system design](docs/system-design.md), [microfrontend contracts](docs/microfrontends.md), and [verification](docs/verification.md).
