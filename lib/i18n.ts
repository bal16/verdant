import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { useSettingsStore } from "@/store/useSettingsStore";

const resources = {
  en: {
    translation: {
      settings: "Settings",
      language: "Language",
      currency: "Currency",
      currency_update_failed: "Failed to update currency — offline or rate unavailable",
      manage_wallets: "Manage Wallets",
      app_lock: "App Lock",
      set_pin: "Set PIN",
      change_pin: "Change PIN",
      data_management: "Data Management",
      import_json: "Import JSON",
      export_json: "Export JSON",
      export_csv: "Export CSV",
      delete_all_records: "Delete All Records",
      theme: "Theme",
      appearance: "Appearance",
      tab_dashboard: "Dashboard",
      tab_transactions: "Transactions",
      tab_analytics: "Analytics",
      tab_budgets: "Budgets",
      tab_settings: "Settings",
      total_balance: "Total Balance",
      spent_this_month: "Spent this month",
      recent_transactions: "Recent Transactions",
      view_all: "View All",
      no_transactions_yet: "No transactions yet.",
      add_your_first_transaction: "Add your first transaction using the + button.",
      income: "Income",
      expense: "Expense",
    },
  },
  id: {
    translation: {
      settings: "Pengaturan",
      language: "Bahasa",
      currency: "Mata Uang",
      currency_update_failed: "Gagal memperbarui mata uang — offline atau kurs tidak tersedia",
      manage_wallets: "Kelola Dompet",
      app_lock: "Kunci Aplikasi",
      set_pin: "Atur PIN",
      change_pin: "Ubah PIN",
      data_management: "Manajemen Data",
      import_json: "Impor JSON",
      export_json: "Ekspor JSON",
      export_csv: "Ekspor CSV",
      delete_all_records: "Hapus Semua Catatan",
      theme: "Tema",
      appearance: "Tampilan",
      tab_dashboard: "Dasbor",
      tab_transactions: "Transaksi",
      tab_analytics: "Analitik",
      tab_budgets: "Anggaran",
      tab_settings: "Pengaturan",
      total_balance: "Total Saldo",
      spent_this_month: "Dikeluarkan bulan ini",
      recent_transactions: "Transaksi Terkini",
      view_all: "Lihat Semua",
      no_transactions_yet: "Belum ada transaksi.",
      add_your_first_transaction: "Tambahkan transaksi pertama Anda dengan tombol +.",
      income: "Pemasukan",
      expense: "Pengeluaran",
    },
  },
};

const initialLanguage = useSettingsStore.getState().language;

i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

useSettingsStore.subscribe((state, prevState) => {
  if (state.language !== prevState.language) {
    i18n.changeLanguage(state.language);
  }
});

export default i18n;
