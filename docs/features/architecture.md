# Architecture Overview: Verdant

**Platform:** React Native (Expo SDK 54) ·
**Storage:** expo-sqlite + Drizzle ORM ·
**State:** Zustand ·
**UI:** NativeWind (TailwindCSS)

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Expo SDK 54 / React Native 0.81 |
| Navigation | Expo Router v6 (file-based) |
| Database | `expo-sqlite` v16 (synchronous API) |
| ORM | `drizzle-orm` 1.0.0-rc.4 |
| State Management | `zustand` v5 |
| Data Validation | `zod` + `drizzle-zod` |
| Styling | `nativewind` v4 (TailwindCSS for RN) |
| UI Primitives | AniUI component set in `components/ui/` (installed from aniui.dev; see `AGENTS.md`) plus feature components and shared cross-feature components in `components/shared/` |
| Icons | `@react-native-vector-icons/ionicons` |
| Bottom Sheets | `@gorhom/bottom-sheet` v5 |
| Animations | `react-native-reanimated` v4 |
| Gestures | `react-native-gesture-handler` |
| Localization | `i18next` + `react-i18next` (`en`, `id`) |
| ID Generation | `@paralleldrive/cuid2` (Generated in Service Layer) |
| Persistent Cache | `@react-native-async-storage/async-storage` (settings & sync state) |
| Secure Storage | `expo-secure-store` + `expo-crypto` (SHA-256 hashed PIN) |
| Biometrics | `expo-local-authentication` |
| Dev Tools | `expo-drizzle-studio-plugin` (in-app DB inspector) |

## Project Structure

```text
money-tracker/
├── app/                        # Expo Router screens & modals (incl. /wallets and /categories)
├── components/                 # Feature UI, AniUI primitives (ui/), and cross-feature shared UI (shared/)
├── db/                         # SQLite + Drizzle setup, schemas & seeds
├── hooks/                      # Custom React hooks (forms, app lock, etc.)
├── lib/                        # Utilities (i18n, currency, date formatting)
├── services/                   # Pure DB access, ledger, sync & secure PIN services
├── store/                      # Zustand stores
├── drizzle/                    # SQLite migrations
└── global.css                  # Tailwind base styles & Light/Dark theme tokens
```

## Database Setup

`db/client.ts` opens a **synchronous** SQLite database file `db.db` and wraps it with Drizzle ORM.

> **Database Integrity Requirement:** `PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;`, and `PRAGMA foreign_keys = ON;` **must** be executed synchronously (`execSync`) upon opening `db.db` before Drizzle/migrations run. `busy_timeout` prevents transient `SQLITE_BUSY` locks, and foreign-key enforcement is mandatory for `ON DELETE CASCADE` / `RESTRICT` rules to take effect in SQLite.

All monetary columns (`wallets.balance`, `wallets.initial_balance`, `transactions.amount`, `budgets.amount`) are stored as **whole IDR integers** (not cents/decimals).

```mermaid
erDiagram
    WALLETS ||--o{ TRANSACTIONS : "source (wallet_id)"
    WALLETS ||--o{ TRANSACTIONS : "target (target_wallet_id)"
    CATEGORIES ||--o{ TRANSACTIONS : "categorizes"
    CATEGORIES ||--o{ BUDGETS : "limits"

    WALLETS {
        string id PK
        string name
        string type
        string icon
        integer balance
        integer initial_balance
        integer created_at
        integer updated_at
    }

    CATEGORIES {
        string id PK
        string name
        string type
        string icon
        string color
        integer created_at
        integer updated_at
    }

    TRANSACTIONS {
        string id PK
        string wallet_id FK
        string target_wallet_id FK
        string category_id FK
        integer amount
        string type
        string notes
        integer transaction_date
        integer synced_at
        integer created_at
        integer updated_at
    }

    BUDGETS {
        string id PK
        string category_id FK
        integer amount
        string period
        integer start_date
        integer end_date
        integer created_at
        integer updated_at
    }

    TOMBSTONES {
        string id PK
        string table_name
        integer deleted_at
    }
```

## Web Backend Overview (`web/`)

A second app lives in `web/` (separate Bun package; root pnpm/Biome/ESLint tooling excludes `web/**`): a TanStack Start + TanStack Router app built with `@cloudflare/vite-plugin` (Nitro was removed), React 19, Tailwind CSS v4 with shadcn **BaseUI** primitives, Better Auth, and Drizzle ORM over PostgreSQL. It is implemented and verified locally against Docker/Podman Compose Postgres (`web/compose.yml`, Postgres 16) and is **not yet deployed** — the Cloudflare Workers + Neon PostgreSQL production deployment is deferred until the owner returns. The mobile cloud client (Google sign-in, foreground/manual push/pull, adoption + identity guard, runtime server URL) is implemented locally but not deployed; local SQLite + JSON sync remains the offline path. Provenance, driver spike, local-dev SSR modes and the MCP server record are in [`web/TEMPLATE.md`](../../web/TEMPLATE.md).

- **Routes vs server functions:** plain HTTP server routes serve non-SSR/programmatic clients — `/api/auth/*` (Better Auth handler), `POST /api/sync/push`, `GET /api/sync/pull`, `GET /api/health`, and `POST/GET /api/mcp` (MCP). Dashboard screens use session-guarded `createServerFn` server functions (timezone-aware reads, account writes, admin invites, API token management). Both are thin adapters over one server-only service layer (`web/src/server/**/*.server.ts`).
- **MCP server (`/api/mcp`):** stateless Streamable HTTP (official SDK pinned at 1.32.2, JSON responses, no MCP session state) authenticated with personal access tokens (`Authorization: Bearer sss_…`, SHA-256 hash-only storage, scopes `read`/`read_write`). Eight tools: six read tools over the same read services, plus two-phase `propose_transaction` → `confirm_transaction`. Confirm is the only financial write surface on web outside the mobile sync-push route and reuses `applySyncPush` (one-row payload with a pre-generated transaction id, synthetic `deviceId` `mcp:<tokenId>`, balance recalculation), so a confirmed transaction reaches mobile on its next pull. Per-token fixed-window rate limit (60/min) and metadata-only audit rows. Implemented locally, not deployed.
- **Schema, counters, registry:** domain tables mirror the mobile SQLite schema (same text cuid ids, integer IDR amounts, enums) plus `userId` + per-user monotonic `serverRevision`, with composite `(userId, id)` primary keys and composite FKs so ids live in their owner's namespace. `sync_counters` allocates revisions atomically per user; `sync_revision_blocks` registers each push's reserved block `open` (heartbeat while executing) → `finished`, which lets pull withhold rows behind in-flight blocks instead of skipping them. Auth tables follow the Better Auth Drizzle adapter shape (`role` carries the admin flag); `invites` is the signup allowlist.
- **Driver branching (`getDb`):** `client.server.ts` is the only DB/env construction point. It reads runtime env (Workers bindings, `process.env` fallback) and branches on the database URL host: Neon hosts use `drizzle-orm/neon-http`, everything else (local compose Postgres) uses `drizzle-orm/node-postgres` with a `pg` Pool. Because neon-http has no interactive transactions, push applies sequential idempotent statements in FK-safe order with balance recalculation last — a failed batch converges on re-push through LWW.
- **Security invariants:** ownership (`userId`) is always derived from the server session (dashboard) or the authenticated token (MCP), never accepted from client payloads; every domain query is `userId`-scoped; dashboard pages make **no financial writes** (account/admin writes only: profile name, session revoke, export, account delete, invites), and the only financial write surface outside the mobile sync-push path is the MCP `confirm_transaction` tool, which requires a `read_write` token and a two-phase draft and goes through `applySyncPush`; secrets (`DATABASE_URL`, auth secret, Google credentials) come only from env and are never committed; pull cursors are safe under concurrent pushes via the block registry (see template doc).

## Key-Value & Secure Storage

While SQLite handles relational financial records, lightweight preferences and security secrets are strictly separated between **AsyncStorage** (non-secret preferences) and **SecureStore** (encrypted PIN hash).

> **Security Boundary:** Raw PINs are never persisted. Only the SHA-256 hash is stored in `expo-secure-store` under the key `app_pin_hash` (without `@` prefix, ensuring Android Keystore key-name compatibility in Expo SDK 54).

```mermaid
classDiagram
    namespace Local_Storage {
        class AsyncStorage {
            <<zustand-persist>>
            +settings-storage
        }
        class SecureStore {
            <<expo-secure-store>>
            +app_pin_hash
            +app_lock_cooldown
        }
    }

    class useSettingsStore {
        +string theme
        +string language
        +string displayCurrency
        +number exchangeRate
        +number lastRateUpdatedAt
        +boolean isAppLockEnabled
        +boolean hasCompletedOnboarding
        +boolean _hasHydrated
    }

    AsyncStorage "1" *-- "1" useSettingsStore : persists
    SecureStore "1" *-- "1" SecurePinService : encrypts PIN hash & cooldown
```

The SecureStore participant is the standalone function module `services/secure-pin.service.ts` (`setPin`/`hasPin`/`verifyPin`/`deletePin` plus cooldown getters/setters), not a service object. `store/useSyncStore.ts` (`sync-cache`, mock sync) is legacy code that the current Settings UI does not use.

## UI Design System

AniUI primitives live in `components/ui/` (`Text`, `Button`, `Card`, `BottomSheet`, `Calendar`, `ThemeProvider`, charts, etc.) and are composed — not forked — by feature components. Cross-feature components reused by more than one feature live in `components/shared/`: `ListRow` (flat rows with hairline separators), `EmptyState`, `SegmentedControl`, `MonthNavigator`, and the bottom-sheet date fields (`DateField`/`DateFieldSheet`). Dashboard balance is the flat `BalanceHeader` in `components/dashboard/`; Settings rows use `SettingRow` in `components/settings/`; the Settings PIN wizard uses `PinCellsInput` and the lock screen uses `PinPad` from `components/app-lock/`. Supports `Light`, `Dark` (Obsidian & Emerald), and `System` modes via semantic CSS variables in `global.css`.

Root startup (`app/_layout.tsx`) provides a database-loading surface matching the splash background (`#09090b` in both color modes) and a plain-language migration-error state with retry and the app version (from Expo config); raw `error.message` is logged only, never shown to users.
