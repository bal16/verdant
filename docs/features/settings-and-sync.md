# Feature: Settings & Sync

## Requirements & Overview

Customize appearance, localization, virtual display currency, wallet configuration, app security (App Lock), local data export/import (True Sync & CSV), and safe record reset.

## State Management & Security Boundaries

- **`useSettingsStore` (AsyncStorage key: `settings-storage`):**
  - Persists **non-secret** preferences only: `theme` (`'light' | 'dark' | 'system'`), `language` (`'en' | 'id'`), `displayCurrency` (`'IDR' | 'USD' | 'EUR'`), `exchangeRate`, `lastRateUpdatedAt`, `isAppLockEnabled`, `hasCompletedOnboarding` (plus runtime `_hasHydrated`).
- **`useSyncStore` (AsyncStorage key: `sync-cache`) — legacy:** The store file still exists with a mock `triggerMockSync`, but the current Settings UI does not use it; local export/import busy state is local component state in `SyncCard`. Do not treat it as the active sync mechanism.
- **`services/secure-pin.service.ts` (`expo-secure-store`):**
  - Exclusively owns security secrets. Stores SHA-256 hashed 4-digit PIN under key **`app_pin_hash`** (no `@` prefix) and lock cooldown metadata under **`app_lock_cooldown`**. Raw PINs are never persisted or stored in AsyncStorage.

## UI & Components

- **Settings Screen (`app/(tabs)/settings.tsx`):**
  - **User Profile (`UserCard`):** One flat row showing the local profile (person icon, local-profile title/subtitle) for v1.0. There is no Google button until Google Auth actually ships in v1.1.
  - **Manage Wallets / Manage Categories:** `SettingRow` links that push the `/wallets` and `/categories` modal screens (each list uses flat `ListRow` rows and opens its bottom-sheet form; their header add actions are labeled buttons).
  - **Preferences (`PreferencesSection`):**
    - **Theme:** Three-option `SegmentedControl` (`Light` / `System` / `Dark` with icons) via `ThemeProvider`; System remains selectable and restorable.
    - **Language:** `EN` / `ID` via `react-i18next` for instant reactive re-rendering, selected from a bottom-sheet radio list.
    - **Display Currency:** `IDR` / `USD` / `EUR` using Virtual Conversion, selected from a bottom-sheet radio list with the last-update label.
  - **Virtual Currency Model:**
    - SQLite permanently stores **whole IDR integers** (Base Currency).
    - Switching `displayCurrency` to `USD`/`EUR` fetches the live rate from Frankfurter API (`api.frankfurter.app`, fallback `api.exchangerate.host`). If offline or fetch fails, the switch is **blocked** with an error alert and the previous currency/rate remain unchanged.
    - UI presentation multiplies `idrAmount * exchangeRate` via `useCurrencyFormatter()`. Form inputs (Add/Edit Transaction, Wallet initial balance, Budget limit) accept the active `displayCurrency` and reverse-convert to IDR integers (`Math.round(input / exchangeRate)`) upon save.
  - **Security (`SecuritySection`):** App Lock toggle (requires setting a 4-digit PIN first if none exists), Set/Change/Remove PIN. Hidden/disabled on web where `SecureStore` is unavailable. The Set/Change PIN sheets use the hybrid pattern — a dot indicator per field, auto-advance focus when a field reaches 4 digits, and the explicit Save/Change submit retained (no auto-submit in Settings, unlike the lock screen).
  - **Cloud Sync row (`SyncCard`):** Honest placeholder state — a “Coming soon” badge and explanatory subtitle only. There is no disabled fake switch and no Google sign-in button until Cloud Sync ships.
  - **Local Sync (True Sync):** Export/Import JSON via `services/sync.module.ts` & `services/sync-file.adapter.ts` (`expo-document-picker` + `expo-file-system`). Merges data using CUID2 IDs, `updated_at` (LWW), **two-way `tombstones`**, FK-safe table order (`categories` → `wallets` → `budgets` → `transactions`), and **atomic post-merge `wallets.balance` recalculation**.
  - **Export CSV:** Exports transactions to CSV for spreadsheet viewing via `services/sync-file.adapter.ts`.
  - **Danger Zone — Delete Records:** A dedicated destructive section (`danger_zone`) whose row explains that wallets/categories are preserved, followed by confirmation via `AlertDialog`. Deleting records removes all transactions, records deleted transaction IDs in `tombstones` (preventing resurrection during future syncs), and resets every wallet's `balance` to its `initial_balance`.
  - **App Version:** Read from Expo config at runtime (`Constants.expoConfig.version`), not a hardcoded string.
- **Lock Screen (`AppLockGate` + `AppLockScreen`):** Renders as an absolute overlay over `<Stack>` (without unmounting navigation state) on cold start or `background → active` transitions when enabled. Biometrics-first with 4-digit PIN fallback and 5 attempts / 30s persistent cooldown. The lock surface is numpad-first and card-free: shield mark, four masked dots (destructive on error), one reserved message line (error / attempts left / cooldown), and a flat numpad whose last row carries biometrics (when available), 0, and backspace. Digits can be tapped or entered by sliding across the pad; holding a key repeats that digit, so repeated-digit PINs stay reachable. A hidden text input keeps hardware keyboards and autofill working. Set PIN and Change PIN share one step-by-step wizard sheet in Settings (segment indicator, back button, `PinCellsInput` with the system keyboard suppressed, custom numpad): Set PIN runs enter → confirm, Change PIN runs current → new → confirm, with Remove PIN on the first step; a PIN is stored and App Lock enabled on completion, and the wizard replaces the previous separate Save/Change sheets.

## Cloud Server & Web Dashboard (`web/`) — implemented locally, not deployed

The custom Cloud Sync backend, web dashboard and MCP server live in `web/` (TanStack Start on `@cloudflare/vite-plugin`; production target: Cloudflare Workers + Neon PostgreSQL). **Status: implemented and verified locally against compose Postgres, but not deployed** — deployment is deferred until the owner returns. The mobile cloud client is implemented locally too (Google sign-in, foreground/manual push/pull, adoption + identity guard, runtime server URL) but not deployed; local JSON sync remains the offline path. Local browser development uses `bun run dev:node` because the workerd/Miniflare dev server cannot reliably reuse a local `pg` Pool across requests; see [`web/TEMPLATE.md`](../../web/TEMPLATE.md) §Local dev SSR modes and §MCP server.

- **Authentication:** Better Auth with Google only, gated by an invite allowlist (an unredeemed invite for the Google email must exist at sign-up; the first invited `ADMIN_EMAIL` account is admin). Web uses cookie sessions. `userId` ownership always comes from the server session (dashboard) or the authenticated MCP token — never from client payloads — and every domain query is `userId`-scoped.
- **Sync push/pull:** `POST /api/sync/push` mirrors the local `importSyncData` merge exactly (tombstones child-first with FK guards, records parent-first, client-`updatedAt` LWW, tombstone wins at `deletedAt >= updatedAt`, then atomic wallet balance recalculation from `initialBalance` + merged transactions). `GET /api/sync/pull?sinceRevision=&limit=` returns the user's rows with `serverRevision > sinceRevision` in ascending order; the client stores only `nextCursor`. A per-user monotonic `serverRevision` (atomic counter + open/finished revision-block registry) makes pull safe against in-flight pushes: pull never advances past a fresh open block, and finished-block gaps never stall it.
- **Web dashboard:** session-guarded finance pages (overview, transactions, analytics, budgets, settings; browser IANA timezone per request, IDR integers). Dashboard pages make no financial writes.
- **Account panel writes:** display-name update, session list/revoke, full data export (JSON sync payload importable by mobile, CSV with the mobile transactions header), typed-confirm account deletion, and admin-only invite management (create/list/revoke).
- **API tokens & MCP client setup:** Settings → API Tokens manages the user's personal access tokens: list (name, scope, created, expires, last used, status), create (name, scope `read` or `read_write`, expiry one year by default, 30 days or never), and revoke (immediate, soft). The `sss_…` value is shown exactly once in the create dialog, with a privacy warning that whatever the AI assistant reads through MCP is sent to that assistant's model. To connect an MCP client (Claude Code, Cursor, …), use the Streamable HTTP transport with server URL `<dashboard origin>/api/mcp` (local: `http://localhost:3000/api/mcp`) and header `Authorization: Bearer <token>`; `read` is enough to query data, `read_write` also allows adding transactions through `propose_transaction` → `confirm_transaction`. Tokens are stored hash-only server-side, and expired or revoked tokens are rejected with 401. The URL is same-origin with the dashboard (no separate MCP URL setting in the web app); the MCP endpoint is implemented locally and not deployed, like the rest of the cloud backend.
- **MCP tools:** six read tools (`get_overview`, `list_transactions`, `get_analytics`, `list_budgets_progress`, `list_wallets`, `list_categories`) plus the two-phase transaction write. A confirmed transaction goes through the same sync push as mobile, so it appears in the app on the next pull. Per-token rate limit is 60 requests/minute; audit rows carry metadata only (tool, status, row count, error class).

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (True Sync / JSON Import)

```mermaid
flowchart TD
    A[User selects JSON file via expo-document-picker] --> B[Read & Validate JSON via expo-file-system]
    B --> C[BEGIN SQLite Transaction]
    C --> D[Phase 1: Merge Incoming Tombstones]
    D --> E{Incoming deleted_at > Local updated_at?}
    E -->|Yes| F[Delete Local Record & Upsert Tombstone]
    E -->|No| G[Keep Local Record]
    F --> H[Phase 2: Merge Tables in FK Order: categories -> wallets -> budgets -> transactions]
    G --> H
    H --> I{ID in Local Tombstones with deleted_at >= JSON updated_at?}
    I -->|Yes| J[Skip Record]
    I -->|No| K{Exists in DB?}
    K -->|No| L[Insert Record]
    K -->|Yes & JSON updated_at > DB updated_at| M[Update Record]
    K -->|Yes & DB newer/equal| J
    L --> N[Phase 3: Recalculate All wallets.balance from initial_balance + Merged Transactions]
    M --> N
    J --> N
    N --> O[COMMIT & Emit sync:completed to Refresh All Stores]
```

### Sequence Diagram (True Sync Import)

```mermaid
sequenceDiagram
    participant UI as Settings Screen
    participant Picker as expo-document-picker
    participant FS as expo-file-system
    participant Sync as services/sync.module.ts
    participant Ledger as services/ledger.service.ts
    participant DB as SQLite

    UI->>Picker: getDocumentAsync({ type: "application/json" })
    Picker-->>UI: Return file URI
    UI->>FS: readAsStringAsync(URI)
    FS-->>UI: Return JSON string
    UI->>Sync: importAndMergeData(jsonString)
    Sync->>Sync: Validate payload schema (Zod)

    Sync->>DB: BEGIN TRANSACTION
    loop Phase 1: For each incoming tombstone
        Sync->>DB: Check target record updated_at
        alt Local record missing or deleted_at > local.updated_at
            Sync->>DB: DELETE local record & UPSERT tombstone
        end
    end

    loop Phase 2: In FK order (categories, wallets, budgets, transactions)
        Sync->>DB: Check local tombstone (deleted_at >= record.updated_at)
        alt Superseded by tombstone
            Sync->>Sync: Skip record
        else Active record
            Sync->>DB: Check existing row by ID
            alt Exists and JSON updated_at > DB updated_at
                Sync->>DB: UPDATE record
            else Does not exist
                Sync->>DB: INSERT record
            end
        end
    end

    Sync->>Ledger: recalculateAllWalletBalances(tx)
    Ledger->>DB: UPDATE wallets SET balance = initial_balance + net(transactions)
    Sync->>DB: COMMIT
    Sync-->>UI: Return success & emit sync:completed
    UI->>UI: Refresh Wallet, Category, Transaction & Budget stores
```
