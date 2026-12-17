// Minimal web dictionary for web copy (spec §11: a small en/id dictionary;
// no general i18n system). Every user-visible string on the auth and
// dashboard pages comes from here so neither locale ships hardcoded copy.
//
// WHY the locale is a cookie (`spendsense_locale`), not navigator sniffing:
// this dictionary is rendered during SSR, so picking a locale from
// `navigator` would flash/hydrate-mismatch. The root loader reads the
// cookie server-side and provides the locale through LocaleProvider;
// the header toggle sets the cookie and reloads so SSR re-renders it.

export type WebLocale = 'en' | 'id';

export const LOCALE_COOKIE_NAME = 'spendsense_locale';

export const DEFAULT_LOCALE: WebLocale = 'en';

export const parseWebLocale = (value: string | undefined | null): WebLocale =>
  value === 'id' || value === 'en' ? value : DEFAULT_LOCALE;

export const localeTag = (locale: WebLocale): string => (locale === 'id' ? 'id-ID' : 'en-US');

export interface AuthCopy {
  signInTitle: string;
  signInSubtitle: string;
  signInWithGoogle: string;
  signInSigningIn: string;
  signInNotInvited: string;
  signInFailed: string;
  signOut: string;
  signOutConfirmTitle: string;
  signOutConfirmDescription: string;
  signOutFailed: string;
}

export interface WebCopy {
  auth: AuthCopy;
  nav: {
    groupFinance: string;
    groupAdmin: string;
    dashboard: string;
    transactions: string;
    analytics: string;
    budgets: string;
    settings: string;
    adminInvites: string;
  };
  locale: {
    label: string;
    en: string;
    id: string;
  };
  palette: {
    actionsGroup: string;
    toggleThemeToLight: string;
    toggleThemeToDark: string;
    switchLanguageToId: string;
    switchLanguageToEn: string;
    signOutSubtitle: string;
    goTo: string;
    searchLabel: string;
    dialogLabel: string;
    noResults: string;
    navigateHint: string;
    openHint: string;
    closeHint: string;
    closeLabel: string;
  };
  common: {
    previousMonth: string;
    nextMonth: string;
    loadFailed: string;
    retry: string;
    cancel: string;
    discard: string;
    income: string;
    expense: string;
    net: string;
  };
  settings: {
    layoutTitle: string;
    layoutDescription: string;
    navProfile: string;
    navAccount: string;
    navAppearance: string;
    navNotifications: string;
    navTokens: string;
    profileDocumentTitle: string;
    accountDocumentTitle: string;
    tokensDocumentTitle: string;
    profile: {
      title: string;
      description: string;
      loading: string;
      nameLabel: string;
      nameRequired: string;
      nameTooLong: string;
      emailLabel: string;
      emailDescription: string;
      adminBadge: string;
      saveButton: string;
      savedToast: string;
      saveFailedToast: string;
    };
    account: {
      securityTitle: string;
      securityDescription: string;
      loadingSessions: string;
      noSessions: string;
      currentBadge: string;
      createdAt: string;
      expiresAt: string;
      unknownDevice: string;
      revokeButton: string;
      revokeDialogTitle: string;
      revokeDialogDescription: string;
      revokeDialogDescriptionCurrent: string;
      revokeConfirm: string;
      revokedToast: string;
      revokeFailedToast: string;
      sessionNotRevokedToast: string;
      dataTitle: string;
      dataDescription: string;
      exportJsonButton: string;
      exportJsonDescription: string;
      exportCsvButton: string;
      exportCsvDescription: string;
      exportedToast: string;
      exportFailedToast: string;
      dangerTitle: string;
      dangerDescription: string;
      deleteButton: string;
      deleteDialogTitle: string;
      deleteDialogDescription: string;
      deleteConfirmLabel: string;
      deleteConfirmButton: string;
      deleteFailedToast: string;
    };
    tokens: {
      title: string;
      description: string;
      createButton: string;
      loading: string;
      empty: string;
      nameColumn: string;
      scopeColumn: string;
      createdAtColumn: string;
      expiresAtColumn: string;
      lastUsedColumn: string;
      statusColumn: string;
      actionsColumn: string;
      neverExpires: string;
      neverUsed: string;
      statusActive: string;
      statusExpired: string;
      statusRevoked: string;
      scopeRead: string;
      scopeReadWrite: string;
      revokeButton: string;
      revokeDialogTitle: string;
      revokeDialogDescription: string;
      revokeConfirm: string;
      revokedToast: string;
      revokeFailedToast: string;
      tokenNotRevokedToast: string;
      createDialogTitle: string;
      createDialogDescription: string;
      nameLabel: string;
      namePlaceholder: string;
      nameRequired: string;
      nameTooLong: string;
      scopeLabel: string;
      scopeDescription: string;
      expiryLabel: string;
      expiryOneYear: string;
      expiryThirtyDays: string;
      expiryNever: string;
      createSubmit: string;
      createdToast: string;
      createFailedToast: string;
      revealDialogTitle: string;
      revealDialogDescription: string;
      revealWarning: string;
      privacyWarning: string;
      copyButton: string;
      copiedButton: string;
      copyHint: string;
      doneButton: string;
    };
  };
  overview: {
    documentTitle: string;
    walletTypeCash: string;
    walletTypeBank: string;
    walletTypeEWallet: string;
    title: string;
    subtitle: string;
    totalBalance: string;
    walletsTitle: string;
    noWallets: string;
    currentPeriod: string;
    previousPeriod: string;
  };
  transactions: {
    documentTitle: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    allWallets: string;
    allCategories: string;
    allTypes: string;
    typeIncome: string;
    typeExpense: string;
    typeTransfer: string;
    date: string;
    wallet: string;
    category: string;
    type: string;
    notes: string;
    amount: string;
    uncategorized: string;
    noResults: string;
    pageOf: string;
    previousPage: string;
    nextPage: string;
    totalCount: string;
    perPage: string;
  };
  analytics: {
    documentTitle: string;
    title: string;
    subtitle: string;
    weeklyTrend: string;
    weekdayExpenses: string;
    cashflowTitle: string;
    currentPeriod: string;
    previousPeriod: string;
    categoryBreakdown: string;
    categoryBreakdownDescription: string;
    total: string;
    noCategoryData: string;
    weekdaysShort: [string, string, string, string, string, string, string];
  };
  budgets: {
    documentTitle: string;
    title: string;
    subtitle: string;
    noBudgets: string;
    remaining: string;
    overBy: string;
    statusUnder: string;
    statusNear: string;
    statusOver: string;
    periodDaily: string;
    periodWeekly: string;
    periodMonthly: string;
    ofLimit: string;
  };
  admin: {
    invites: {
      documentTitle: string;
      title: string;
      subtitle: string;
      createTitle: string;
      emailLabel: string;
      emailPlaceholder: string;
      emailDescription: string;
      emailRequired: string;
      emailInvalid: string;
      createButton: string;
      createdToast: string;
      alreadyInvitedToast: string;
      createFailedToast: string;
      listTitle: string;
      loading: string;
      noInvites: string;
      emailColumn: string;
      statusColumn: string;
      statusPending: string;
      statusRedeemed: string;
      invitedAtColumn: string;
      redeemedAtColumn: string;
      actionsColumn: string;
      notRedeemed: string;
      revokeButton: string;
      revokeDialogTitle: string;
      revokeDialogDescription: string;
      revokeConfirm: string;
      revokedToast: string;
      revokeFailedToast: string;
      alreadyRedeemedToast: string;
      inviteNotFoundToast: string;
    };
  };
}

const enAuth: AuthCopy = {
  signInTitle: 'Sign in to SpendSense',
  signInSubtitle: 'Continue with Google to access your cloud dashboard.',
  signInWithGoogle: 'Continue with Google',
  signInSigningIn: 'Redirecting to Google…',
  signInNotInvited: 'This email is not invited yet. Ask an admin for an invite to continue.',
  signInFailed: 'Sign-in failed. Please try again.',
  signOut: 'Sign out',
  signOutConfirmTitle: 'Sign out of SpendSense?',
  signOutConfirmDescription:
    'You will be signed out on this device. Your data stays saved in your account.',
  signOutFailed: 'Could not sign out. Please try again.'
};

const idAuth: AuthCopy = {
  signInTitle: 'Masuk ke SpendSense',
  signInSubtitle: 'Lanjutkan dengan Google untuk membuka dashboard cloud Anda.',
  signInWithGoogle: 'Lanjutkan dengan Google',
  signInSigningIn: 'Mengalihkan ke Google…',
  signInNotInvited: 'Email ini belum diundang. Minta undangan dari admin untuk melanjutkan.',
  signInFailed: 'Gagal masuk. Silakan coba lagi.',
  signOut: 'Keluar',
  signOutConfirmTitle: 'Keluar dari SpendSense?',
  signOutConfirmDescription:
    'Anda akan keluar di perangkat ini. Data Anda tetap tersimpan di akun Anda.',
  signOutFailed: 'Tidak dapat keluar. Silakan coba lagi.'
};

const en: WebCopy = {
  auth: enAuth,
  nav: {
    groupFinance: 'Finance',
    groupAdmin: 'Administration',
    dashboard: 'Dashboard',
    transactions: 'Transactions',
    analytics: 'Analytics',
    budgets: 'Budgets',
    settings: 'Settings',
    adminInvites: 'Invites'
  },
  locale: {
    label: 'Language',
    en: 'EN',
    id: 'ID'
  },
  palette: {
    actionsGroup: 'Actions',
    toggleThemeToLight: 'Switch to light mode',
    toggleThemeToDark: 'Switch to dark mode',
    switchLanguageToId: 'Switch language to Indonesian',
    switchLanguageToEn: 'Switch language to English',
    signOutSubtitle: 'End this device session',
    goTo: 'Go to {name}',
    searchLabel: 'Search commands',
    dialogLabel: 'Command palette',
    noResults: 'No results found.',
    navigateHint: 'navigate',
    openHint: 'open',
    closeHint: 'close',
    closeLabel: 'Close command palette'
  },
  common: {
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    loadFailed: 'Could not load this data. Please try again.',
    retry: 'Retry',
    cancel: 'Cancel',
    discard: 'Discard',
    income: 'Income',
    expense: 'Expense',
    net: 'Net'
  },
  settings: {
    layoutTitle: 'Settings',
    layoutDescription: 'Manage your profile, account and preferences.',
    navProfile: 'Profile',
    navAccount: 'Account',
    navAppearance: 'Appearance',
    navNotifications: 'Notifications',
    navTokens: 'API tokens',
    profileDocumentTitle: 'SpendSense: Profile settings',
    accountDocumentTitle: 'SpendSense: Account settings',
    tokensDocumentTitle: 'SpendSense: API tokens',
    profile: {
      title: 'Profile',
      description: 'This is how others will see you on the site.',
      loading: 'Loading profile…',
      nameLabel: 'Name',
      nameRequired: 'Name must not be empty.',
      nameTooLong: 'Name must be at most 100 characters.',
      emailLabel: 'Email',
      emailDescription: 'Used for sign-in and account notices. It cannot be changed here.',
      adminBadge: 'Admin',
      saveButton: 'Update profile',
      savedToast: 'Profile updated',
      saveFailedToast: 'Could not update your profile. Please try again.'
    },
    account: {
      securityTitle: 'Security & devices',
      securityDescription:
        'Devices signed in to your account. Revoking a device signs it out immediately.',
      loadingSessions: 'Loading sessions…',
      noSessions: 'No active sessions found.',
      currentBadge: 'Current',
      createdAt: 'Created',
      expiresAt: 'Expires',
      unknownDevice: 'Unknown device',
      revokeButton: 'Revoke',
      revokeDialogTitle: 'Revoke this session?',
      revokeDialogDescription: 'The device will be signed out and will need to sign in again.',
      revokeDialogDescriptionCurrent:
        'This is your current session. You will be signed out of the dashboard on this device.',
      revokeConfirm: 'Revoke session',
      revokedToast: 'Session revoked',
      revokeFailedToast: 'Could not revoke this session. Please try again.',
      sessionNotRevokedToast: 'This session was already revoked.',
      dataTitle: 'Your data',
      dataDescription: 'Download a copy of your synced data.',
      exportJsonButton: 'Export JSON',
      exportJsonDescription: 'Full sync payload, importable on mobile.',
      exportCsvButton: 'Export CSV',
      exportCsvDescription: 'Your transactions as a spreadsheet.',
      exportedToast: 'Export downloaded',
      exportFailedToast: 'Could not export your data. Please try again.',
      dangerTitle: 'Danger zone',
      dangerDescription:
        'These actions are permanent. Download your data first if you might need it.',
      deleteButton: 'Delete account',
      deleteDialogTitle: 'Delete your account?',
      deleteDialogDescription:
        'This permanently deletes your account and all of your synced data. It cannot be undone.',
      deleteConfirmLabel: 'Type {word} to confirm',
      deleteConfirmButton: 'Delete account',
      deleteFailedToast: 'Could not delete your account. Please try again.'
    },
    tokens: {
      title: 'API tokens',
      description:
        'Personal access tokens let your AI assistant read and add SpendSense data through MCP.',
      createButton: 'Create token',
      loading: 'Loading tokens…',
      empty: 'No API tokens yet.',
      nameColumn: 'Name',
      scopeColumn: 'Scope',
      createdAtColumn: 'Created',
      expiresAtColumn: 'Expires',
      lastUsedColumn: 'Last used',
      statusColumn: 'Status',
      actionsColumn: 'Actions',
      neverExpires: 'Never',
      neverUsed: 'Never used',
      statusActive: 'Active',
      statusExpired: 'Expired',
      statusRevoked: 'Revoked',
      scopeRead: 'Read',
      scopeReadWrite: 'Read & write',
      revokeButton: 'Revoke',
      revokeDialogTitle: 'Revoke this token?',
      revokeDialogDescription:
        'Applications using this token lose access immediately. This cannot be undone.',
      revokeConfirm: 'Revoke token',
      revokedToast: 'Token revoked',
      revokeFailedToast: 'Could not revoke this token. Please try again.',
      tokenNotRevokedToast: 'This token was already revoked.',
      createDialogTitle: 'Create API token',
      createDialogDescription: 'Give the token a name and choose what it may do.',
      nameLabel: 'Name',
      namePlaceholder: 'e.g. Claude Desktop',
      nameRequired: 'Name must not be empty.',
      nameTooLong: 'Name must be at most 60 characters.',
      scopeLabel: 'Scope',
      scopeDescription:
        'Read allows querying data. Read & write also allows adding transactions, always after an explicit confirmation.',
      expiryLabel: 'Expiry',
      expiryOneYear: '1 year',
      expiryThirtyDays: '30 days',
      expiryNever: 'Never',
      createSubmit: 'Create token',
      createdToast: 'Token created',
      createFailedToast: 'Could not create this token. Please try again.',
      revealDialogTitle: 'Copy your token now',
      revealDialogDescription:
        'This is the only time the token value is shown. Store it somewhere safe.',
      revealWarning: 'You will not be able to see it again after closing this dialog.',
      privacyWarning:
        'Anything this token can read is sent to your AI client and may be processed by its model. Only connect clients you trust.',
      copyButton: 'Copy',
      copiedButton: 'Copied',
      copyHint: 'Copy is unavailable here. Select the token text and copy it manually.',
      doneButton: 'Done'
    }
  },
  overview: {
    documentTitle: 'SpendSense: Overview',
    walletTypeCash: 'Cash',
    walletTypeBank: 'Bank',
    walletTypeEWallet: 'E-wallet',
    title: 'Overview',
    subtitle: 'Balances and cashflow for the viewed month.',
    totalBalance: 'Total balance',
    walletsTitle: 'Wallets',
    noWallets: 'No wallets yet.',
    currentPeriod: 'Current period',
    previousPeriod: 'Previous period'
  },
  transactions: {
    documentTitle: 'SpendSense: Transactions',
    title: 'Transactions',
    subtitle: 'Income, expenses, and transfers for the viewed month.',
    searchPlaceholder: 'Search notes…',
    allWallets: 'All wallets',
    allCategories: 'All categories',
    allTypes: 'All types',
    typeIncome: 'Income',
    typeExpense: 'Expense',
    typeTransfer: 'Transfer',
    date: 'Date',
    wallet: 'Wallet',
    category: 'Category',
    type: 'Type',
    notes: 'Notes',
    amount: 'Amount',
    uncategorized: 'Uncategorized',
    noResults: 'No transactions match these filters.',
    pageOf: 'Page {page} of {pages}',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    totalCount: '{count} transactions',
    perPage: 'Rows per page'
  },
  analytics: {
    documentTitle: 'SpendSense: Analytics',
    title: 'Analytics',
    subtitle: 'Trends and breakdowns for the viewed month.',
    weeklyTrend: 'Weekly trend',
    weekdayExpenses: 'Expenses by weekday',
    cashflowTitle: 'Cashflow',
    currentPeriod: 'Current period',
    previousPeriod: 'Previous period',
    categoryBreakdown: 'Category breakdown',
    categoryBreakdownDescription: 'Expense spending by category.',
    total: 'Total',
    noCategoryData: 'No categorized expenses this month.',
    weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  },
  budgets: {
    documentTitle: 'SpendSense: Budgets',
    title: 'Budgets',
    subtitle: 'Spending progress for budgets in the viewed month.',
    noBudgets: 'No budgets overlap this month.',
    remaining: '{amount} remaining',
    overBy: '{amount} over budget',
    statusUnder: 'Under budget',
    statusNear: 'Near limit',
    statusOver: 'Over budget',
    periodDaily: 'Daily',
    periodWeekly: 'Weekly',
    periodMonthly: 'Monthly',
    ofLimit: 'of limit'
  },
  admin: {
    invites: {
      documentTitle: 'SpendSense: Admin invites',
      title: 'Invites',
      subtitle:
        'Email addresses allowed to sign up. An invite is used once, when its owner first signs in with Google.',
      createTitle: 'Invite someone',
      emailLabel: 'Email',
      emailPlaceholder: 'name@yourcompany.com',
      emailDescription:
        'Capitalization does not matter — we match it however they type it at sign-in.',
      emailRequired: 'Email must not be empty.',
      emailInvalid: 'Enter a valid email address.',
      createButton: 'Create invite',
      createdToast: 'Invite created',
      alreadyInvitedToast: 'This email is already invited.',
      createFailedToast: 'Could not create this invite. Please try again.',
      listTitle: 'Allowlist',
      loading: 'Loading invites…',
      noInvites: 'No invites yet.',
      emailColumn: 'Email',
      statusColumn: 'Status',
      statusPending: 'Pending',
      statusRedeemed: 'Redeemed',
      invitedAtColumn: 'Invited',
      redeemedAtColumn: 'Redeemed',
      actionsColumn: 'Actions',
      notRedeemed: '—',
      revokeButton: 'Revoke',
      revokeDialogTitle: 'Revoke this invite?',
      revokeDialogDescription:
        'Revoke the invite for {email}? This email will no longer be able to sign up.',
      revokeConfirm: 'Revoke invite',
      revokedToast: 'Invite revoked',
      revokeFailedToast: 'Could not revoke this invite. Please try again.',
      alreadyRedeemedToast: 'This invite was already redeemed and cannot be revoked.',
      inviteNotFoundToast: 'This invite no longer exists.'
    }
  }
};

const id: WebCopy = {
  auth: idAuth,
  nav: {
    groupFinance: 'Keuangan',
    groupAdmin: 'Administrasi',
    dashboard: 'Dashboard',
    transactions: 'Transaksi',
    analytics: 'Analisis',
    budgets: 'Anggaran',
    settings: 'Pengaturan',
    adminInvites: 'Undangan'
  },
  locale: {
    label: 'Bahasa',
    en: 'EN',
    id: 'ID'
  },
  palette: {
    actionsGroup: 'Aksi',
    toggleThemeToLight: 'Beralih ke mode terang',
    toggleThemeToDark: 'Beralih ke mode gelap',
    switchLanguageToId: 'Ganti bahasa ke Bahasa Indonesia',
    switchLanguageToEn: 'Ganti bahasa ke English',
    signOutSubtitle: 'Akhiri sesi perangkat ini',
    goTo: 'Buka {name}',
    searchLabel: 'Cari perintah',
    dialogLabel: 'Palet perintah',
    noResults: 'Tidak ada hasil.',
    navigateHint: 'navigasi',
    openHint: 'buka',
    closeHint: 'tutup',
    closeLabel: 'Tutup palet perintah'
  },
  common: {
    previousMonth: 'Bulan sebelumnya',
    nextMonth: 'Bulan berikutnya',
    loadFailed: 'Data tidak dapat dimuat. Silakan coba lagi.',
    retry: 'Coba lagi',
    cancel: 'Batal',
    discard: 'Buang',
    income: 'Pemasukan',
    expense: 'Pengeluaran',
    net: 'Bersih'
  },
  settings: {
    layoutTitle: 'Pengaturan',
    layoutDescription: 'Kelola profil, akun, dan preferensi Anda.',
    navProfile: 'Profil',
    navAccount: 'Akun',
    navAppearance: 'Tampilan',
    navNotifications: 'Notifikasi',
    navTokens: 'Token API',
    profileDocumentTitle: 'SpendSense: Pengaturan profil',
    accountDocumentTitle: 'SpendSense: Pengaturan akun',
    tokensDocumentTitle: 'SpendSense: Token API',
    profile: {
      title: 'Profil',
      description: 'Beginilah orang lain melihat Anda di situs ini.',
      loading: 'Memuat profil…',
      nameLabel: 'Nama',
      nameRequired: 'Nama tidak boleh kosong.',
      nameTooLong: 'Nama maksimal 100 karakter.',
      emailLabel: 'Email',
      emailDescription: 'Dipakai untuk masuk dan pemberitahuan akun. Tidak dapat diubah di sini.',
      adminBadge: 'Admin',
      saveButton: 'Perbarui profil',
      savedToast: 'Profil diperbarui',
      saveFailedToast: 'Tidak dapat memperbarui profil Anda. Silakan coba lagi.'
    },
    account: {
      securityTitle: 'Keamanan & perangkat',
      securityDescription:
        'Perangkat yang masuk ke akun Anda. Mencabut perangkat akan langsung mengeluarkannya.',
      loadingSessions: 'Memuat sesi…',
      noSessions: 'Tidak ada sesi aktif.',
      currentBadge: 'Saat ini',
      createdAt: 'Dibuat',
      expiresAt: 'Berakhir',
      unknownDevice: 'Perangkat tidak dikenal',
      revokeButton: 'Cabut',
      revokeDialogTitle: 'Cabut sesi ini?',
      revokeDialogDescription: 'Perangkat akan dikeluarkan dan harus masuk lagi.',
      revokeDialogDescriptionCurrent:
        'Ini sesi Anda saat ini. Anda akan dikeluarkan dari dashboard di perangkat ini.',
      revokeConfirm: 'Cabut sesi',
      revokedToast: 'Sesi dicabut',
      revokeFailedToast: 'Tidak dapat mencabut sesi ini. Silakan coba lagi.',
      sessionNotRevokedToast: 'Sesi ini sudah dicabut.',
      dataTitle: 'Data Anda',
      dataDescription: 'Unduh salinan data tersinkron Anda.',
      exportJsonButton: 'Ekspor JSON',
      exportJsonDescription: 'Payload sinkron lengkap, dapat diimpor di mobile.',
      exportCsvButton: 'Ekspor CSV',
      exportCsvDescription: 'Transaksi Anda sebagai spreadsheet.',
      exportedToast: 'Ekspor diunduh',
      exportFailedToast: 'Tidak dapat mengekspor data Anda. Silakan coba lagi.',
      dangerTitle: 'Zona berbahaya',
      dangerDescription:
        'Tindakan ini permanen. Unduh data Anda terlebih dahulu bila mungkin dibutuhkan.',
      deleteButton: 'Hapus akun',
      deleteDialogTitle: 'Hapus akun Anda?',
      deleteDialogDescription:
        'Ini akan menghapus akun dan seluruh data tersinkron Anda secara permanen. Tindakan ini tidak dapat dibatalkan.',
      deleteConfirmLabel: 'Ketik {word} untuk konfirmasi',
      deleteConfirmButton: 'Hapus akun',
      deleteFailedToast: 'Tidak dapat menghapus akun Anda. Silakan coba lagi.'
    },
    tokens: {
      title: 'Token API',
      description:
        'Token akses pribadi memungkinkan asisten AI Anda membaca dan menambah data SpendSense melalui MCP.',
      createButton: 'Buat token',
      loading: 'Memuat token…',
      empty: 'Belum ada token API.',
      nameColumn: 'Nama',
      scopeColumn: 'Cakupan',
      createdAtColumn: 'Dibuat',
      expiresAtColumn: 'Berakhir',
      lastUsedColumn: 'Terakhir dipakai',
      statusColumn: 'Status',
      actionsColumn: 'Aksi',
      neverExpires: 'Tidak pernah',
      neverUsed: 'Belum pernah',
      statusActive: 'Aktif',
      statusExpired: 'Kedaluwarsa',
      statusRevoked: 'Dicabut',
      scopeRead: 'Baca',
      scopeReadWrite: 'Baca & tulis',
      revokeButton: 'Cabut',
      revokeDialogTitle: 'Cabut token ini?',
      revokeDialogDescription:
        'Aplikasi yang memakai token ini langsung kehilangan akses. Tindakan ini tidak dapat dibatalkan.',
      revokeConfirm: 'Cabut token',
      revokedToast: 'Token dicabut',
      revokeFailedToast: 'Tidak dapat mencabut token ini. Silakan coba lagi.',
      tokenNotRevokedToast: 'Token ini sudah dicabut.',
      createDialogTitle: 'Buat token API',
      createDialogDescription: 'Beri nama token dan pilih apa yang boleh dilakukannya.',
      nameLabel: 'Nama',
      namePlaceholder: 'mis. Claude Desktop',
      nameRequired: 'Nama tidak boleh kosong.',
      nameTooLong: 'Nama maksimal 60 karakter.',
      scopeLabel: 'Cakupan',
      scopeDescription:
        'Baca mengizinkan mengambil data. Baca & tulis juga mengizinkan menambah transaksi, selalu setelah konfirmasi eksplisit.',
      expiryLabel: 'Masa berlaku',
      expiryOneYear: '1 tahun',
      expiryThirtyDays: '30 hari',
      expiryNever: 'Tidak pernah',
      createSubmit: 'Buat token',
      createdToast: 'Token dibuat',
      createFailedToast: 'Tidak dapat membuat token ini. Silakan coba lagi.',
      revealDialogTitle: 'Salin token Anda sekarang',
      revealDialogDescription:
        'Ini satu-satunya kali nilai token ditampilkan. Simpan di tempat yang aman.',
      revealWarning: 'Anda tidak akan bisa melihatnya lagi setelah dialog ini ditutup.',
      privacyWarning:
        'Apa pun yang bisa dibaca token ini dikirim ke klien AI Anda dan dapat diproses oleh modelnya. Hanya hubungkan klien yang Anda percaya.',
      copyButton: 'Salin',
      copiedButton: 'Tersalin',
      copyHint: 'Salin tidak tersedia di sini. Pilih teks token dan salin manual.',
      doneButton: 'Selesai'
    }
  },
  overview: {
    documentTitle: 'SpendSense: Ringkasan',
    walletTypeCash: 'Tunai',
    walletTypeBank: 'Bank',
    walletTypeEWallet: 'E-wallet',
    title: 'Ringkasan',
    subtitle: 'Saldo dan arus kas untuk bulan yang dilihat.',
    totalBalance: 'Total saldo',
    walletsTitle: 'Dompet',
    noWallets: 'Belum ada dompet.',
    currentPeriod: 'Periode ini',
    previousPeriod: 'Periode sebelumnya'
  },
  transactions: {
    documentTitle: 'SpendSense: Transaksi',
    title: 'Transaksi',
    subtitle: 'Pemasukan, pengeluaran, dan transfer untuk bulan yang dilihat.',
    searchPlaceholder: 'Cari catatan…',
    allWallets: 'Semua dompet',
    allCategories: 'Semua kategori',
    allTypes: 'Semua tipe',
    typeIncome: 'Pemasukan',
    typeExpense: 'Pengeluaran',
    typeTransfer: 'Transfer',
    date: 'Tanggal',
    wallet: 'Dompet',
    category: 'Kategori',
    type: 'Tipe',
    notes: 'Catatan',
    amount: 'Jumlah',
    uncategorized: 'Tanpa kategori',
    noResults: 'Tidak ada transaksi yang cocok dengan filter ini.',
    pageOf: 'Halaman {page} dari {pages}',
    previousPage: 'Halaman sebelumnya',
    nextPage: 'Halaman berikutnya',
    totalCount: '{count} transaksi',
    perPage: 'Baris per halaman'
  },
  analytics: {
    documentTitle: 'SpendSense: Analisis',
    title: 'Analisis',
    subtitle: 'Tren dan rincian untuk bulan yang dilihat.',
    weeklyTrend: 'Tren mingguan',
    weekdayExpenses: 'Pengeluaran per hari',
    cashflowTitle: 'Arus kas',
    currentPeriod: 'Periode ini',
    previousPeriod: 'Periode sebelumnya',
    categoryBreakdown: 'Rincian kategori',
    categoryBreakdownDescription: 'Pengeluaran berdasarkan kategori.',
    total: 'Total',
    noCategoryData: 'Tidak ada pengeluaran berkategori bulan ini.',
    weekdaysShort: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
  },
  budgets: {
    documentTitle: 'SpendSense: Anggaran',
    title: 'Anggaran',
    subtitle: 'Progres belanja anggaran pada bulan yang dilihat.',
    noBudgets: 'Tidak ada anggaran pada bulan ini.',
    remaining: 'Sisa {amount}',
    overBy: 'Lebih {amount} dari anggaran',
    statusUnder: 'Di bawah anggaran',
    statusNear: 'Mendekati batas',
    statusOver: 'Melebihi anggaran',
    periodDaily: 'Harian',
    periodWeekly: 'Mingguan',
    periodMonthly: 'Bulanan',
    ofLimit: 'dari batas'
  },
  admin: {
    invites: {
      documentTitle: 'SpendSense: Undangan admin',
      title: 'Undangan',
      subtitle:
        'Alamat email yang diizinkan mendaftar. Undangan dipakai sekali, saat pemiliknya pertama kali masuk dengan Google.',
      createTitle: 'Undang seseorang',
      emailLabel: 'Email',
      emailPlaceholder: 'nama@perusahaan.com',
      emailDescription:
        'Huruf besar/kecil tidak berpengaruh — kami mencocokkannya bagaimana pun mereka mengetiknya saat masuk.',
      emailRequired: 'Email tidak boleh kosong.',
      emailInvalid: 'Masukkan alamat email yang valid.',
      createButton: 'Buat undangan',
      createdToast: 'Undangan dibuat',
      alreadyInvitedToast: 'Email ini sudah diundang.',
      createFailedToast: 'Tidak dapat membuat undangan ini. Silakan coba lagi.',
      listTitle: 'Daftar izin',
      loading: 'Memuat undangan…',
      noInvites: 'Belum ada undangan.',
      emailColumn: 'Email',
      statusColumn: 'Status',
      statusPending: 'Menunggu',
      statusRedeemed: 'Sudah dipakai',
      invitedAtColumn: 'Diundang',
      redeemedAtColumn: 'Dipakai',
      actionsColumn: 'Aksi',
      notRedeemed: '—',
      revokeButton: 'Cabut',
      revokeDialogTitle: 'Cabut undangan ini?',
      revokeDialogDescription:
        'Cabut undangan untuk {email}? Email ini tidak akan lagi dapat mendaftar.',
      revokeConfirm: 'Cabut undangan',
      revokedToast: 'Undangan dicabut',
      revokeFailedToast: 'Tidak dapat mencabut undangan ini. Silakan coba lagi.',
      alreadyRedeemedToast: 'Undangan ini sudah dipakai dan tidak dapat dicabut.',
      inviteNotFoundToast: 'Undangan ini sudah tidak ada.'
    }
  }
};

export const copyByLocale: Record<WebLocale, WebCopy> = { en, id };

export const getWebCopy = (locale: WebLocale): WebCopy => copyByLocale[locale];

export const authCopyByLocale: Record<WebLocale, AuthCopy> = {
  en: enAuth,
  id: idAuth
};

// Default-locale auth copy for any caller outside LocaleProvider; the
// sign-in page and header read the provider locale instead.
export const authCopy: AuthCopy = enAuth;
