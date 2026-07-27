# Architecture Overview: SpendSense

**Platform:** React Native (Expo SDK 54) · **Storage:** expo-sqlite + Drizzle ORM · **State:** Zustand · **UI:** NativeWind (TailwindCSS)

## Tech Stack
| Layer | Technology |
|-------|-----------|
| Framework | Expo SDK 54 / React Native 0.81 |
| Navigation | Expo Router v6 (file-based) |
| Database | `expo-sqlite` v16 (synchronous API) |
| ORM | `drizzle-orm` 1.0.0-rc.4 |
| State Management | `zustand` v5 |
| Styling | `nativewind` v4 (TailwindCSS for RN) |
| UI Primitives | Custom components + `@rn-primitives` |
| Icons | `@react-native-vector-icons/ionicons` |
| Bottom Sheets | `@gorhom/bottom-sheet` v5 |
| Animations | `react-native-reanimated` v4 |
| Gestures | `react-native-gesture-handler` |
| UUID Generation | `expo-crypto` (`randomUUID()`) |
| Persistent Cache | `@react-native-async-storage/async-storage` (for sync state) |
| Dev Tools | `expo-drizzle-studio-plugin` (in-app DB inspector) |

## Project Structure
```text
money-tracker/
├── app/                        # Expo Router screens
├── components/                 # UI components
├── db/                         # SQLite + Drizzle setup & schemas
├── services/                   # Pure DB access functions
├── store/                      # Zustand stores
├── drizzle/                    # Migrations
└── global.css                  # Tailwind base styles
```

## Database Setup
`db/client.ts` opens a **synchronous** SQLite database file `db.db` and wraps it with Drizzle ORM.
*Note: WAL mode and foreign key enforcement are commented out currently. (TODO)*

```mermaid
erDiagram
    WALLETS ||--o{ TRANSACTIONS : "has"
    CATEGORIES ||--o{ TRANSACTIONS : "has"
    CATEGORIES ||--o{ BUDGETS : "has"

    WALLETS {
        string id PK
        string name
        string type
        string icon
        integer balance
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
    }

    TRANSACTIONS {
        string id PK
        string wallet_id FK
        string category_id FK
        integer amount
        string type
        string notes
        integer transaction_date
        integer synced_at
        integer created_at
    }

    BUDGETS {
        string id PK
        string category_id FK
        integer amount
        string period
        integer start_date
        integer end_date
        integer created_at
    }
```

## UI Design System
Found in `components/ui/`, includes primitives like `Text`, `Button`, `Card`, `BottomSheet`, `ThemeProvider`, etc.
