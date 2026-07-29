# Feature: Wallets

## Requirements & Overview

Track money across multiple wallets (e.g. Cash, Bank, E-Wallet).

## Database Schema

### `wallets`

- `id` (CUID2)
- `name` (TEXT)
- `type` ('cash' | 'bank' | 'e-wallet')
- `icon` (TEXT)
- `balance` (INTEGER in IDR cents)
- `initial_balance` (INTEGER in IDR cents, tracks the starting balance)
- `created_at` (INTEGER)
- `updated_at` (INTEGER)

Default Wallets (Seeded): Uang Tunai, Rekening Bank, E-Wallet.

## Service & Store

- **Service:** `wallet.service.ts`
- **Store:** `useWalletStore`

## UI & Components

- **WalletCard:** Chip UI in dashboard.
- **BalanceCard:** Overall balance display.
- **Wallet Picker:** A horizontal scrollable list of wallet chips integrated into the `AddTransactionSheet`.
- **Wallet Form:** Bottom sheet form in the **Manage Wallets** screen to create, edit, and safely delete wallet records (blocks deletion if transactions exist).

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Wallet CRUD & Balance)

```mermaid
flowchart LR
    A[User UI] -->|Create/Edit Wallet| B[useWalletStore]
    A -->|View Balance| C[Dashboard UI]
    B --> D{wallet.service.ts}
    D -->|Insert/Update| E[(DB: Wallets)]
    E --> F[Return Wallet]
    F --> G[Store Updates State]
    G --> H[UI Re-renders]
    C -->|Reads from| G
```

### Sequence Diagram (Wallet Balance Calculation)

```mermaid
sequenceDiagram
    participant UI as Dashboard Screen
    participant Store as useWalletStore
    participant Service as wallet.service.ts
    participant DB as SQLite

    UI->>Store: fetchWallets()
    Store->>Service: getWallets()
    Service->>DB: SELECT * FROM wallets
    DB-->>Service: Return wallets data
    Service-->>Store: Return Wallets[]
    Store->>Store: Update local state (wallets)
    Store-->>UI: Render WalletCard & BalanceCard
```
