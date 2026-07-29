import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { useSettingsStore } from '@/store/useSettingsStore';

const resources = {
  en: { 
    translation: { 
      settings: "Settings", 
      language: "Language", 
      currency: "Currency",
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
      appearance: "Appearance"
    } 
  },
  id: { 
    translation: { 
      settings: "Pengaturan", 
      language: "Bahasa", 
      currency: "Mata Uang",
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
      appearance: "Tampilan"
    } 
  }
};

const initialLanguage = useSettingsStore.getState().language;

i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

useSettingsStore.subscribe((state, prevState) => {
  if (state.language !== prevState.language) {
    i18n.changeLanguage(state.language);
  }
});

export default i18n;
