# Feature: Settings & Sync

## Requirements & Overview

Customize preferences, manage data, app security, localization, and true local sync.

## State Management

- **Store:** `useSyncStore` (persists `lastSyncedAt`), `useSettingsStore` (persists theme, language, base currency, custom PIN, and app lock toggle).

## UI & Components

- **Settings Screen (`app/(tabs)/settings.tsx`)**:
  - **User Profile**: Display "Local Account" for v1.0.
  - **Preferences**: Theme (Light/Dark/System), Language (System/EN/ID via `react-i18next` for real-time switching), Base Currency (IDR/USD/EUR).
  - **Currency Conversion**: Uses a "Virtual Conversion" model. `useSettingsStore` stores `displayCurrency` and an `exchangeRate` fetched from an API. The SQLite database always stores values in IDR, and the UI multiplies by the `exchangeRate` on-the-fly to prevent destructive rounding errors.
  - **Security**: App Lock toggle, Set/Change Custom PIN.
  - **Local Sync (True Sync)**: Export/Import JSON. Merges data using CUIDs and `updated_at`. Utilizes a `tombstones` table to track deleted records and prevent ghost records.
  - **Export CSV**: Export transactions to CSV for spreadsheet viewing.
  - **Delete Records**: Clears all transactions and resets wallet balances to their initial balance (or 0), but retains configured Wallets and Categories. All deletions require confirmation via an `AlertDialog`.
- **Lock Screen**: Overlays the app on startup/resume if App Lock is enabled. Uses Biometrics with Custom PIN fallback.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (True Sync / JSON Import)

```mermaid
flowchart LR
    A[User UI] -->|Select JSON File| B[Parse JSON]
    B --> C{Iterate Records}
    C -->|Record from JSON| D{Check DB by ID}
    D -->|Not Found| E[Insert Record]
    D -->|Found| F{Compare updatedAt}
    F -->|JSON is newer| G[Update DB Record]
    F -->|DB is newer| H[Skip Record]
    D -->|ID in Tombstones| H
    E --> I[Next Record]
    G --> I
    H --> I
    I -->|More Records?| C
    I -->|Done| J[Refresh Stores & UI]
```

### Sequence Diagram (True Sync Import)

```mermaid
sequenceDiagram
    participant UI as Settings Screen
    participant FS as expo-file-system
    participant Service as sync.service.ts
    participant DB as SQLite

    UI->>FS: documentPicker.getDocumentAsync()
    FS-->>UI: return file URI
    UI->>FS: readAsStringAsync(URI)
    FS-->>UI: return JSON string
    UI->>Service: importAndMergeData(jsonString)
    Service->>Service: JSON.parse()
    
    Service->>DB: BEGIN TRANSACTION
    loop For each parsed record
        Service->>DB: Check Tombstones by ID
        alt Exists in Tombstones
            Service->>Service: Skip (Record was deleted locally)
        else Not deleted
            Service->>DB: Check if ID exists in Table
            alt Exists
                Service->>Service: Compare `updatedAt`
                alt JSON > DB
                    Service->>DB: UPDATE record
                end
            else Does Not Exist
                Service->>DB: INSERT record
            end
        end
    end
    Service->>DB: COMMIT
    Service-->>UI: Return Success
    UI->>UI: Trigger global state refresh
```
