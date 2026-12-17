# Microfrontend architecture

[Documentation home](../README.md#documentation)

## Why this boundary?

Activity is a read-only, presentation-oriented feature with its own cadence and UI state. Splitting it proves an independently built runtime boundary without fragmenting the market cache, bid transaction flow or navigation. The host remains authoritative for market data, dataset and connection state. The marketplace table, filtering and bid form stay in the host because they are tightly coupled at present.

MarketPulse uses **Module Federation through the Vite integration** (`@module-federation/vite`), not a Webpack production build. Vite remains the existing build and development tool. Both configurations share React and React DOM as singletons, including subpath imports, with the exact package versions required by the host and remote. This retains one React rendering context for the embedded feature.

## Physical boundaries

```mermaid
flowchart LR
    subgraph Host["Host build · dist/"]
        App["App.tsx"]
        Query["useMarket + TanStack Query"]
        Wrapper["FederatedActivity"]
        Fallback["LocalActivity"]
        App --> Query
        App --> Wrapper
        Wrapper -. "error/timeout" .-> Fallback
    end
    subgraph Remote["Independent activity build · dist-activity/"]
        Entry["remoteEntry.js"]
        Panel["./Panel"]
        Preview["Standalone preview"]
        Entry --> Panel
        Preview --> Panel
    end
    Wrapper -->|"lazy runtime import"| Entry
    Query -->|"readonly events via props"| Wrapper
    Wrapper -->|"ActivityProps v1"| Panel
```

| Contract | Value |
| --- | --- |
| Container | `marketpulse_activity` |
| Host alias | `activity` |
| Exposed module | `./Panel` |
| Default entry | `/remotes/activity/remoteEntry.js` |
| Export shape | Default React component; numeric `contractVersion` |
| Contract owner | `shared/activity-contract.ts` |
| Props | Readonly events, connection status, paused state |
| Dependency sharing | React and React DOM singleton declarations |
| Failure boundary | Lazy-load timeout (8 seconds), contract check, component error boundary |

The remote does not import the host's QueryClient or open an EventSource. Expansion state stays in the remote. The host provides a common visual style; the standalone preview imports the same base stylesheet. Style and contract compatibility must be reviewed if releases diverge.

## Develop and build independently

```bash
# Build both artifacts, then serve them locally
npm run build
npm start

# Rebuild just the activity remote
npm run build:activity

# Rebuild just the shell
npm run build:host

# Isolated preview with deterministic synthetic events
# http://127.0.0.1:4174/remotes/activity/
```

Host files live in `dist/`; remote files live in `dist-activity/`. The Node service mounts the latter at `/remotes/activity/` and can be pointed at a replacement directory with `ACTIVITY_DIST_DIR`. The entry is served with `Cache-Control: no-cache`; dependent assets have a one-hour cache policy for this local demo. In a separately deployed setup, publish all remote assets together at the expected base path, retain old hashed chunks while clients may need them, and switch the routing target atomically. The host does not require a rebuild for compatible updates at its existing URL.

A host build can also specify a deployment-specific entry using `VITE_ACTIVITY_REMOTE_URL`. Cross-origin delivery would require compatible routing/base paths, correct JavaScript MIME and CORS settings, an explicit HTTPS `ACTIVITY_TRUSTED_ORIGIN` for the server CSP, and security review. No external CDN deployment is configured or verified.

## Compatibility and rollout checklist

1. Make additive props changes optional; coordinate breaking changes through `contractVersion`.
2. Keep React/React DOM sharing compatible with the shell.
3. Run isolated preview and integrated browser tests against the candidate artifact.
4. Publish the complete remote directory, not just `remoteEntry.js`.
5. Switch traffic to the new directory or origin only after validation; retain the previous complete release for rollback.
6. If the contract or runtime is incompatible, serve the previous remote; the shell's local fallback keeps the feed usable during recovery.

The current CI builds both artifacts from the same repository and uploads them as separate downloadable artifacts (marketpulse-host and marketpulse-activity-remote). Independently addressable artifacts are real; independent release pipelines, separate team ownership and public deployment are **future work**.

## Trade-offs

- Federation adds client runtime and emitted assets. The bundle budget is now per artifact and includes fallback/preview assets; see [measurements](verification.md).
- Shared singleton dependencies reduce the risk of incompatible React contexts but impose release coordination.
- The remote executes in the same trust boundary as the shell, so a remote is not a security sandbox.
- Failure isolation is at the feature boundary, not process isolation. A malicious or heavily CPU-bound remote can still affect the page.
- Returning to the local feed is intentionally simpler than a retry loop. Reload the host after correcting the remote.
- For a single team with no independent release need, a modular monolith may be preferable. This project demonstrates the cost/benefit trade-off explicitly.

Reference: [official Vite federation integration](https://module-federation.io/integrations/build-tool/vite.html).
