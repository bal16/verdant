# Feature: Wallets

## Requirements & Overview
Track money across multiple wallets (e.g. Cash, Bank, E-Wallet).

## Database Schema

### `wallets`
- `id` (UUID)
- `name` (TEXT)
- `type` ('cash' | 'bank' | 'e-wallet')
- `icon` (TEXT)
- `balance` (INTEGER in IDR cents)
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

## Status & TODOs
*Tracked in [Kanban Board](../todo/)*
