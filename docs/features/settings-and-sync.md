# Feature: Settings & Sync

## Requirements & Overview

Customize appearance, localization, virtual display currency, wallet configuration, app security (App Lock), local data export/import (True Sync & CSV), and safe record reset.

## State Management & Security Boundaries

- **`useSettingsStore` (AsyncStorage key: `settings-storage`):**
  - Persists **non-secret** preferences only: `theme` (`'light' | 'dark' | 'system'`), `language` (`'en' | 'id'`), `displayCurrency` (`'IDR' | 'USD' | 'EUR'`), `exchangeRate`, `lastRateUpdatedAt`, `isAppLockEnabled`, `hasCompletedOnboarding` (plus runtime `_hasHydrated`).
- **`useSyncStore` (AsyncStorage key: `sync-cache`):**
  - Persists `lastSyncedAt`.
- **`services/secure-pin.ts` (`expo-secure-store`):**
  - Exclusively owns security secrets. Stores SHA-256 hashed 4-digit PIN under key **`app_pin_hash`** (no `@` prefix) and lock cooldown metadata under **`app_lock_cooldown`**. Raw PINs are never persisted or stored in AsyncStorage.

## UI & Components

- **Settings Screen (`app/(tabs)/settings.tsx`):**
  - **User Profile:** Displays `"Local Account"` for v1.0 (Google Auth planned for v1.1).
  - **Manage Wallets:** Entry point to Wallet CRUD screen/bottom sheet.
  - **Preferences (`PreferencesSection`):**
    - **Theme:** `Light` / `Dark` / `System` via `ThemeProvider`.
    - **Language:** `EN` / `ID` via `react-i18next` for instant reactive re-rendering.
    - **Display Currency:** `IDR` / `USD` / `EUR` using Virtual Conversion.
  - **Virtual Currency Model:**
    - SQLite permanently stores **whole IDR integers** (Base Currency).
    - Switching `displayCurrency` to `USD`/`EUR` fetches the live rate from Frankfurter API (`api.frankfurter.app`, fallback `api.exchangerate.host`). If offline or fetch fails, the switch is **blocked** with an error toast and the previous currency/rate remain unchanged.
    - UI presentation multiplies `idrAmount * exchangeRate` via `useCurrencyFormatter()`. Form inputs (Add/Edit Transaction, Wallet initial balance, Budget limit) accept the active `displayCurrency` and reverse-convert to IDR integers (`Math.round(input / exchangeRate)`) upon save.
  - **Security (`SecuritySection`):** App Lock toggle (requires setting a 4-digit PIN first if none exists), Set/Change/Remove PIN. Hidden/disabled on web where `SecureStore` is unavailable.
  - **Local Sync (True Sync):** Export/Import JSON via `services/sync.module.ts` & `services/sync-file.adapter.ts` (`expo-document-picker` + `expo-file-system`). Merges data using CUID2 IDs, `updated_at` (LWW), **two-way `tombstones`**, FK-safe table order (`wallets` → `categories` → `transactions` → `budgets`), and **atomic post-merge `wallets.balance` recalculation**.
  - **Export CSV:** Exports transactions to CSV for spreadsheet viewing via `services/sync-file.adapter.ts`.
  - **Delete Records:** Deletes all transactions, records deleted transaction IDs in `tombstones` (preventing resurrection during future syncs), and resets every wallet's `balance` to its `initial_balance`. Preserves Wallets and Categories. Requires confirmation via `AlertDialog`.
- **Lock Screen (`AppLockGate` + `AppLockScreen`):** Renders as an absolute overlay over `<Stack>` (without unmounting navigation state) on cold start or `background → active` transitions when enabled. Biometrics-first with 4-digit PIN fallback and 5 attempts / 30s persistent cooldown.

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
    F --> H[Phase 2: Merge Tables in FK Order: wallets -> categories -> transactions -> budgets]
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

    loop Phase 2: In FK order (wallets, categories, transactions, budgets)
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
