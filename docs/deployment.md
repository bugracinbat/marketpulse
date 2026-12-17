# Container delivery and Azure deployment

**Status:** deployment implementation and reference architecture. No Azure resources have been created by this repository. No cloud availability, performance, or cost claims are made. The local demo remains infrastructure-free.

## Choose a runtime

| Mode | Command | Exposure | State |
| --- | --- | --- | --- |
| Native demo | `npm ci && npm run build && npm start` | Loopback only | Memory |
| Container stack | `docker compose --profile app up --build --wait` | Loopback published ports | PostgreSQL + Redis |
| Azure restricted portfolio | Reviewed Terraform plan/apply | HTTPS, narrow IP allowlist, role sessions | External managed PostgreSQL, optional managed Redis |

For the container stack, visit http://127.0.0.1:4174. Check `curl -fsS http://127.0.0.1:4174/health/ready`. Stop with `docker compose --profile app down`; add `-v` only if you intend to delete local data. The compose profile explicitly opts into unauthenticated demo binding inside a container published only on loopback. Never use that override on an exposed host.

The multi-stage image builds both the host and separately federated activity remote, installs production dependencies in the runtime stage, runs as an unprivileged user, and checks database readiness. The app responds to SIGTERM by closing streams, stopping new connections and closing dependencies, with a ten-second deadline.

## Azure reference architecture

```mermaid
flowchart LR
  Dev[GitHub Actions manual publish] -->|OIDC / AcrPush| ACR[Azure Container Registry]
  User[Trusted browser] -->|HTTPS / IP allowlist| ACA[Container Apps]
  ACR -->|Managed identity / AcrPull| ACA
  KV[Key Vault] -->|Secret references / managed identity| ACA
  ACA -->|Private network / TLS| PG[(Managed PostgreSQL)]
  ACA -.->|Private network / TLS| Redis[(Optional Azure Managed Redis)]
  ACA --> Logs[Log Analytics]
```

The Terraform root creates the resource group, registry, virtual network and delegated application subnet, private endpoint subnet, Container Apps environment, managed identity, role assignments, Key Vault and Log Analytics. The application is created only when an image digest is supplied. PostgreSQL and Redis are intentionally external prerequisites, not resources silently created by Terraform; attach their private endpoints/private DNS to the VNet (or provide equivalent private routed services). Use a dedicated database and least-privilege application account with permissions to initialize the schema. Azure Managed Redis should use a single-endpoint compatible configuration, with TLS and an authenticated connection URL; this app is not configured for Redis Cluster client mode.

## Configuration contract

| Environment | Configuration |
| --- | --- |
| Listener | HOST=0.0.0.0, PORT=4174 |
| Auth | AUTH_MODE=required; exact HTTPS AUTH_ORIGIN; AUTH_COOKIE_SECURE=1 |
| Secrets | AUTH_SESSION_SECRET, AUTH_VIEWER_KEY, AUTH_BIDDER_KEY, AUTH_OPERATOR_KEY |
| Persistence | DATABASE_URL; optional REDIS_URL |
| Simulator | SIMULATE_BIDS=0 |
| Health | /health/live and /health/ready |

The app accepts a PostgreSQL TLS URL with `sslmode=verify-full` and an optional `rediss://` URL. Percent-encode credentials. Verify provider certificates and DNS resolution. Do not paste secrets into terminals that record command history, GitHub logs, tfvars, or work items. Only versionless secret references are stored in the Terraform app definition; the secrets themselves are created outside Terraform. Terraform state still needs encryption and restricted access.

## Bootstrap and deploy (manual, billable)

1. Review Azure pricing, quotas, regional availability and permission boundaries. Set a budget and alerts before provisioning; alerts are not a hard spending cap. Use a disposable subscription/resource group if appropriate. No workflow automatically applies Terraform.
2. Install Azure CLI and Terraform 1.10+, authenticate with an account authorized for the planned resource group and scoped role assignments. Use an encrypted remote state backend with restricted RBAC and locking for shared deployments; provision that separately. For an individual dry run, run `terraform init -backend=false` then `terraform validate` in `infra/azure`.
3. Copy `portfolio.tfvars.example` to an ignored `portfolio.tfvars` and replace the placeholder subscription, operator object ID and globally unique prefix. Leave image_digest null. Run `terraform plan -var-file=portfolio.tfvars -out=foundation.tfplan`, review all resources and costs, then apply only after approval. The foundation itself incurs costs.
4. Create/configure the managed data services separately. Use the VNet/private endpoint subnet outputs and link necessary private DNS zones. Ensure app-to-database connectivity and TLS. Populate the Key Vault secrets named session-secret, viewer-key, bidder-key, operator-key, database-url and optionally redis-url using a secure operator session. Generate four distinct cryptographically random keys; session secret at least 32 bytes, role keys at least 24 bytes. Allow time for RBAC propagation.
5. Set up a dedicated Azure federated identity for GitHub with subject `repo:bugracinbat/marketpulse:environment:marketpulse-azure`, scoped AcrPush and sufficient registry read permission for the publish commands. Create the GitHub environment marketpulse-azure, restrict it to main and enable applicable protection rules before running. Set its variables AZURE_CLIENT_ID, AZURE_TENANT_ID, AZURE_SUBSCRIPTION_ID, AZURE_ACR_NAME. No client secret is needed.
6. Manually run **Publish Azure image (manual)** on main, typing PUBLISH. It only pushes to the existing registry, not the app. Copy the sha256 digest from the workflow summary to image_digest. Add your trusted public IPv4 CIDR(s) (/24–/32) to allowed_ipv4_cidrs. Set enable_redis only after setting redis-url. Review a new Terraform plan and apply if approved. Check that the app's output URL matches the configured origin.
7. From an allowed network, verify HTTPS, readiness, sign-in/roles, bid persistence after a revision restart, activity remote loading and SSE reconnect. From an untrusted network verify the ingress refuses access. A monitored real deployment test is still required.

## Rollback, incident response, and cost control

- Keep a known-good immutable digest. Roll back by setting it in the Terraform inputs, reviewing the plan and applying. A rollback does not revert schema or data; test schema compatibility and back up PostgreSQL first.
- A single replica is deliberate: keep the demonstration's process-local rate limit predictable. Do not claim multi-replica production readiness; use external identity, distributed edge limits, network hardening, load tests and audit requirements before public use. See [security](security.md) and [observability](observability.md).
- Log Analytics retention and ingestion quota help bound logging, not total spend. Container registry, minimum running replica, managed databases, networking, storage and egress may incur charges even when nobody visits. Check actual pricing before apply.
- To retire an environment: export required database backups; review `terraform plan -destroy -var-file=portfolio.tfvars`; apply only after explicit approval; separately remove externally owned data resources and private DNS/endpoint resources when safe. Preserve shared state storage. Key Vault purge protection retains deleted vault names during retention; do not attempt an irreversible purge. Verify the Azure resource inventory and cost reports afterward.

## Reference documentation

- [Azure Container Apps VNet integration](https://learn.microsoft.com/azure/container-apps/vnet-custom)
- [Container Apps Terraform resource](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/container_app)
- [GitHub and Azure OIDC](https://learn.microsoft.com/azure/developer/github/connect-from-azure-openid-connect)
- [Azure Container Apps Key Vault secrets](https://learn.microsoft.com/azure/container-apps/manage-secrets)
