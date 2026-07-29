# Product Requirements Document: SpendSense

## Product Overview

**Product Vision:** To provide a fast, offline-first, and privacy-focused personal finance tracker that empowers users to effortlessly manage their money without the friction of complex setups.

**Target Users:** Gen-Z and Millennials looking for a simple, fast, and privacy-focused expense tracking solution.

**Business Objectives:** Focus on user retention and daily active usage through a frictionless, fast tracking experience.

**Success Metrics:**

- Daily Active Users (DAU) and Weekly Active Users (WAU).
- Average time to log a transaction (target: < 5 seconds).
- User retention rate after 30 days.

## User Personas

### Persona 1: Alex (The Budget-Conscious Millennial)

- **Demographics:** 26 years old, Graphic Designer, high technical proficiency.
- **Goals:** Wants to track daily spending to ensure they stay within their monthly limits.
- **Pain Points:** Existing apps are too slow, require internet, or force them to create an account before tracking.
- **User Journey:** Opens the app daily, uses the quick-add sheet to log coffee and lunch expenses, checks the dashboard to see remaining balances.

### Persona 2: Sarah (The Privacy-Focused Gen-Z)

- **Demographics:** 21 years old, University Student, mobile-first user.
- **Goals:** Keep track of pocket money and e-wallet balances across multiple apps (Ovo, GoPay, Cash).
- **Pain Points:** Distrusts apps that store financial data on the cloud.
- **User Journey:** Sets up 3 different wallets, records income from parents, tracks daily transport and food, occasionally reviews the analytics page.

## Feature Requirements

| Feature | Description | User Stories | Priority | Acceptance Criteria | Dependencies |
| --------- | ------------- | ------------- | ---------- | --------------------- | -------------- |
| **Local DB Storage** | Offline-first database | As a user, I want my data saved locally so I can use the app without internet. | Must | Data persists across app restarts using SQLite. | None |
| **Transaction Management** | CRUD for income & expenses | As a user, I want to add, edit, and delete my transactions. | Must | Add transaction sheet supports income/expense toggle, notes, and wallet picker. Can edit/delete from list. | Local DB Storage |
| **Wallets Management** | CRUD for wallets | As a user, I want to create and manage multiple wallets. | Must | Can add new wallets, see total balances across all wallets, and balances update automatically based on transactions. | Local DB Storage |
| **Budgets** | Budget limits by category (e.g., daily, weekly, monthly) | As a user, I want to set spending limits so I don't overspend. | Must | Can set limits per category for a specific period and view a progress bar. | Local DB Storage |
| **Analytics Dashboard** | Visual charts of spending trends | As a user, I want to see my spending habits visually. | Must | Includes a chart showing spending over time. | Transaction Management |
| **Cloud Sync & Google Auth** | Backup and sync data across devices | As a user, I want to back up my data safely. | Should | Can authenticate with Google and sync SQLite data to the cloud. | Auth Provider |

## User Flows

### Flow 1: Quick Add Transaction

1. User taps the "+" quick-add tab button from anywhere in the app.
2. Bottom sheet slides up.
3. User toggles Income/Expense (if needed) and selects a category.
4. User enters the amount using the custom numpad and adds an optional note.
5. User selects a wallet from a horizontal scrollable list of wallet chips.
6. User taps "Save". The transaction is committed and the selected wallet's balance is automatically updated at the database level.
   - *Alternative path:* User closes the sheet by swiping down (cancels action).
   - *Error state:* If amount is 0, show an error toast.

### Flow 2: Managing Budgets

1. User navigates to the "Analytics" tab and switches to the "Budgets" segment.
2. User taps "+ Create New Budget".
3. User selects a category and enters a limit amount for the chosen period.
4. User taps "Save".
5. Budget card appears with a progress bar indicating current spending vs limit.

### Flow 3: Managing Wallets

1. User navigates to the "Settings" tab and taps "Manage Wallets".
2. User views the list of current wallets and their balances.
3. User taps the "+" button to open the Wallet Sheet.
4. User enters a name, initial balance, type, and selects an icon, then taps "Save".
5. Alternatively, user taps an existing wallet to edit its details or delete it. Deletion is blocked if the wallet has transaction history.

## Non-Functional Requirements

### Performance

- **Load Time:** App should start and show the dashboard in < 2 seconds.
- **Concurrent Users:** N/A (offline first, single user per device).
- **Response Time:** Writing a transaction to SQLite and updating UI should be < 100ms.

### Security

- **Authentication:** Local-only initially. Google Auth for v1.1.
- **Authorization:** N/A (single user app).
- **Data Protection:** Data remains on-device. No telemetry on financial data.

### Compatibility

- **Devices:** iOS and Android mobile phones.
- **Browsers:** N/A (React Native App).
- **Screen Sizes:** Optimized for standard mobile screen sizes (iPhone SE up to Pro Max, standard Androids).

### Accessibility

- **Compliance Level:** WCAG 2.1 AA (Target).
- **Specific Requirements:** High contrast mode support, dynamic text sizing, VoiceOver/TalkBack support for transaction values.

## Technical Specifications

### Frontend

- **Technology Stack:** Expo SDK 54, React Native 0.81, Zustand for state.
- **Design System:** NativeWind (TailwindCSS) with custom UI primitives.
- **Responsive Design:** Mobile-first layout using SafeArea insets.

### Backend

- **Technology Stack:** Local SQLite via `expo-sqlite`. No backend API for v1.0.
- **API Requirements:** N/A for MVP. (v1.1 will require a sync API).
- **Database:** Drizzle ORM managing `wallets`, `categories`, `transactions`, and `budgets` tables.

### Infrastructure

- **Hosting:** App stores (Google Play, Apple App Store) via Expo EAS.
- **Scaling:** N/A (client-side processing).
- **CI/CD:** GitHub Actions with Expo EAS Build for automated testing and APK/IPA generation.

## Analytics & Monitoring

- **Key Metrics:** Daily Active Users, Retention Rate.
- **Events:** App Open, Transaction Added, Budget Created, Theme Changed.
- **Dashboards:** Basic analytics provided by app store consoles or opt-in anonymous telemetry (e.g., PostHog/Sentry).
- **Alerting:** Crashlytics / Sentry alerts for fatal app crashes.

## Release Planning

### MVP (v1.0)

- **Features:** Income/Expense tracking, Wallet CRUD, Balance calculation, Budgets, Analytics, Edit/Delete transactions.
- **Timeline:** TBD
- **Success Criteria:** App runs flawlessly offline without crashes. Users can fully manage their personal finances.

### Future Releases

- **v1.1:** Cloud Sync (mock -> real implementation) and Google Auth integration.
- **v1.2:** Cross-device budget sharing, export to CSV/PDF.

## Open Questions & Assumptions

- **Question 1:** What cloud provider will be used for Sync in v1.1 (Supabase, Firebase, custom backend)?
- **Resolved:** We will support multiple currencies (IDR, USD, EUR) via a Virtual Conversion mechanism, anchored permanently to a single Base Currency (IDR) in the SQLite database to avoid floating point precision loss and destructive updates.
- **Assumption 1:** Users are willing to trust local storage without immediate cloud backups.
- **Assumption 2:** The current DB schema is flexible enough to handle future sync logic (e.g., via `synced_at` column).

## Appendix

### Competitive Analysis

- **Competitor 1 (Wallet by BudgetBakers):** Strengths: Rich features, bank sync. Weaknesses: Cluttered UI, slow, requires account.
- **Competitor 2 (Money Manager):** Strengths: Great offline capabilities. Weaknesses: Outdated UI design.

### User Research Findings

- **Finding 1:** Speed of entry is the most critical factor for expense trackers.
- **Finding 2:** Gen-Z users highly value aesthetic, dark-mode ready interfaces.

### AI Conversation Insights

- **Conversation 1:** Discussed project naming; "SpendSense" selected over DompetKu or PocketTrack.
- **Conversation 2:** Confirmed MVP scope; all core features (Income/Expense, Budgets, Analytics) in v1.0, Google Auth & Cloud Sync pushed to v1.1.
- **AI-Generated Edge Cases:** Handled the need for wallet balance updates upon transaction creation/deletion.
- **AI-Suggested Improvements:** Implementing actual calculations for `totalBalance` and replacing hardcoded UI mocks.

### Glossary

- **Offline-First:** An architecture where the app works fully locally and syncs to a server in the background (if enabled).
- **Zustand:** A small, fast, and scalable barebones state-management solution for React.
