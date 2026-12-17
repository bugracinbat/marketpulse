# Frontend workspace and design primitives

[Documentation home](../README.md#documentation)

## User workflows

- Open **Customize table and saved views** to switch between comfortable and compact density, or hide Category and Bid count. Listing identity, watch action, confirmed price and closing time remain available.
- Search, filter and sort the marketplace; save a named view capturing these filters and the table layout. Apply or delete a saved view later. Saving the same name (case-insensitive) replaces it. Eight views per device, names up to 40 characters, search up to 120 characters.
- Views are independent of the dataset and contain no account credentials, market snapshots, or bid history. Reloading restores the layout and view library; applying a saved view explicitly restores filters. Existing watchlist storage remains separate.
- Large listings retain virtual scrolling and paginated navigation. The table resets measurement and position when layout changes; header and body columns are removed structurally, not just hidden with CSS. Native tables, fieldsets, labels, buttons and disclosure semantics preserve accessible browser behavior.

## State ownership

```mermaid
flowchart TD
  Controls[Workspace controls] --> Local[React workspace state]
  Local --> Store[Versioned localStorage]
  Local --> Table[Table preferences and filters]
  Query[TanStack Query authoritative snapshot] --> Table
  SSE[Ordered SSE patches] --> Query
  Form[Bid form] --> Pending[Transient pending intent]
  Pending --> Table
  Form --> HTTP[HTTP bid with idempotency key]
  HTTP -->|Validated committed patch| Query
  HTTP -->|Rejection or uncertainty| Clear[Remove pending intent]
  HTTP -->|Refresh / gap| Query
```

Server state and preference state are intentionally disjoint. The storage parser rejects unsupported schema versions, caps input size and view count, normalizes column keys and rejects malformed filters. Local storage is optional. There is no cross-device synchronization, automatic migration from future versions, or shared saved-view backend.

## Bid interaction: pending intent, not speculative financial state

While a simulated bid is in progress, the row displays a separate pending amount and all bid actions and dataset switching are disabled. The current bid, count and event revision are still authoritative. A rejected or interrupted request removes the pending intent; it never restores a potentially stale snapshot. Retries of the same amount keep the same idempotency ID.

On a successful response, validate the committed patch, listing identity and amount, then use the existing revision guard to reconcile the response with TanStack Query. If SSE already delivered it, the stale/duplicate patch is ignored; if the response skips revisions, keep the current snapshot and refresh. A validated response is followed by a snapshot refresh. No synthetic revision or fake event enters the cache. This is a deliberate alternative to optimistic financial cache mutation: competing bidders can change a price while a request is outstanding.

## Design system

The new Button primitive provides typed primary and secondary variants, native disabled and submit semantics, and continues the existing visual language. CSS custom properties define surface, control/panel radius, spacing, focus and primary action color. The workspace uses native controls and responsive layout rather than building a custom ARIA grid. Existing Metric and ConnectionStatus remain independent typed components.

Storybook includes button variants and disabled state, interactive workspace controls, a compact table and a pending-bid example. The catalog is built in CI. This is a small incremental component system, not a complete theme engine.

## Verification

- Node tests cover malformed local storage, invalid filters, duplicate views, serialization, bounds and copy isolation.
- Playwright checks saved-view persistence, structural column visibility, compact density, accessibility of the expanded controls and pending/rejected bid behavior.
- Existing Playwright tests retain search, watchlist, mobile overflow, virtualization, actual bids, federation fallback and protected mode.
- Existing CSS/JS gzip budgets are unchanged. Automated axe tests are not a full manual accessibility audit. Image-based visual diff baselines and cross-browser coverage remain future work.

See [verification](verification.md) and [architecture decisions](architecture.md).
