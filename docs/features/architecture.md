# Architecture Overview: SpendSense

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
| UI Primitives | Custom components + `@rn-primitives` |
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
├── app/                        # Expo Router screens & modals
├── components/                 # UI components & design system primitives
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

## Key-Value & Secure Storage

While SQLite handles relational financial records, lightweight preferences and security secrets are strictly separated between **AsyncStorage** (non-secret preferences) and **SecureStore** (encrypted PIN hash).

> **Security Boundary:** Raw PINs are never persisted. Only the SHA-256 hash is stored in `expo-secure-store` under the key `app_pin_hash` (without `@` prefix, ensuring Android Keystore key-name compatibility in Expo SDK 54).

```mermaid
classDiagram
    namespace Local_Storage {
        class AsyncStorage {
            <<zustand-persist>>
            +settings-storage
            +sync-cache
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

    class useSyncStore {
        +integer lastSyncedAt
    }

    AsyncStorage "1" *-- "1" useSettingsStore : persists
    AsyncStorage "1" *-- "1" useSyncStore : persists
    SecureStore "1" *-- "1" SecurePinService : encrypts PIN hash & cooldown
```

## UI Design System

Found in `components/ui/`, including primitives like `Text`, `Button`, `Card`, `BottomSheet`, `DatePicker`/`MonthPicker`, `ThemeProvider`, etc. Supports `Light`, `Dark` (Obsidian & Emerald), and `System` modes via semantic CSS variables in `global.css`.
