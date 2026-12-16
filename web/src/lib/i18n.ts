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
}

export interface WebCopy {
  auth: AuthCopy;
  nav: {
    groupFinance: string;
    dashboard: string;
    transactions: string;
    analytics: string;
    budgets: string;
    settings: string;
    settingsSubtitle: string;
  };
  locale: {
    label: string;
    en: string;
    id: string;
  };
  common: {
    previousMonth: string;
    nextMonth: string;
    loadFailed: string;
    retry: string;
    income: string;
    expense: string;
    net: string;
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
}

const enAuth: AuthCopy = {
  signInTitle: 'Sign in to SpendSense',
  signInSubtitle: 'Continue with Google to access your cloud dashboard.',
  signInWithGoogle: 'Continue with Google',
  signInSigningIn: 'Redirecting to Google…',
  signInNotInvited: 'This email is not invited yet. Ask an admin for an invite to continue.',
  signInFailed: 'Sign-in failed. Please try again.',
  signOut: 'Sign out'
};

const idAuth: AuthCopy = {
  signInTitle: 'Masuk ke SpendSense',
  signInSubtitle: 'Lanjutkan dengan Google untuk membuka dashboard cloud Anda.',
  signInWithGoogle: 'Lanjutkan dengan Google',
  signInSigningIn: 'Mengalihkan ke Google…',
  signInNotInvited: 'Email ini belum diundang. Minta undangan dari admin untuk melanjutkan.',
  signInFailed: 'Gagal masuk. Silakan coba lagi.',
  signOut: 'Keluar'
};

const en: WebCopy = {
  auth: enAuth,
  nav: {
    groupFinance: 'Finance',
    dashboard: 'Dashboard',
    transactions: 'Transactions',
    analytics: 'Analytics',
    budgets: 'Budgets',
    settings: 'Settings',
    settingsSubtitle: 'Account & preferences'
  },
  locale: {
    label: 'Language',
    en: 'EN',
    id: 'ID'
  },
  common: {
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    loadFailed: 'Could not load this data. Please try again.',
    retry: 'Retry',
    income: 'Income',
    expense: 'Expense',
    net: 'Net'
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
  }
};

const id: WebCopy = {
  auth: idAuth,
  nav: {
    groupFinance: 'Keuangan',
    dashboard: 'Dashboard',
    transactions: 'Transaksi',
    analytics: 'Analisis',
    budgets: 'Anggaran',
    settings: 'Pengaturan',
    settingsSubtitle: 'Akun & preferensi'
  },
  locale: {
    label: 'Bahasa',
    en: 'EN',
    id: 'ID'
  },
  common: {
    previousMonth: 'Bulan sebelumnya',
    nextMonth: 'Bulan berikutnya',
    loadFailed: 'Data tidak dapat dimuat. Silakan coba lagi.',
    retry: 'Coba lagi',
    income: 'Pemasukan',
    expense: 'Pengeluaran',
    net: 'Bersih'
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
