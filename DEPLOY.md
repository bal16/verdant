Viewed app.json:27-72
Listed directory money-tracker
Created eas.json

Saya sudah membuatkan file `eas.json` dasar untuk project kamu, jadi konfigurasi build-nya sudah siap. File ini berisi profile `development`, `preview` (untuk tes APK lokal), dan `production`.

Berikut adalah langkah-langkah untuk melakukan **EAS Build Local** (build aplikasinya di komputer kamu sendiri, bukan di cloud Expo):

### 1. Install EAS CLI (Jika Belum)
Pastikan kamu sudah menginstall Expo Application Services CLI secara global:
```bash
npm install -g eas-cli
```

### 2. Login ke Expo
Kamu harus login dulu agar EAS bisa melakukan pengecekan project:
```bash
eas login
```

### 3. Jalankan Local Build
Gunakan perintah ini untuk mem-build aplikasi di komputermu. Flag `--local` adalah kunci agar proses build berjalan secara offline menggunakan resource komputermu.

**Untuk Android (APK):**
Ini akan menghasilkan file `.apk` langsung (menggunakan profile `preview` yang sudah saya set di `eas.json`):
```bash
eas build --platform android --profile preview --local
```

**Untuk Android (AAB - Production):**
Jika kamu mau build untuk di-upload ke Google Play Store:
```bash
eas build --platform android --profile production --local
```

**Untuk iOS:**
*(Catatan: Local build iOS HANYA bisa dilakukan jika kamu menggunakan **macOS** dan sudah menginstall Xcode).*
```bash
eas build --platform ios --profile production --local
```

---

### 💡 Persyaratan Sistem (Khusus Local Build)
Karena build berjalan di komputer kamu sendiri menggunakan Linux, pastikan hal-hal berikut sudah terkonfigurasi dengan benar agar proses Android build tidak error:

#### 1. Konfigurasi Java 17 Portable
EAS Build (dan React Native) membutuhkan **Java 17**. Daripada menginstall Java secara global yang bisa konflik dengan Java 26 bawaan sistemmu, kita menggunakan versi portable:
1. Download JDK 17:
   ```bash
   wget https://download.java.net/java/GA/jdk17.0.2/dfd4a8d0985749f896bed50d7138ee7f/8/GPL/openjdk-17.0.2_linux-x64_bin.tar.gz
   tar xzf openjdk-17.0.2_linux-x64_bin.tar.gz
   ```
2. Pastikan file `eas.json` mu sudah memiliki `env` yang mengarah ke folder JDK portable ini agar EAS CLI tidak menggunakan Java bawaan sistem:
   ```json
    "production": {
      "env": {
        "JAVA_HOME": "/mnt/d/Bal/Collage/Project/money-tracker/jdk-17.0.2"
      }
    }
   ```

#### 2. Android SDK (Command Line Tools)
Kamu bisa menggunakan SDK Command Line Tools dari AUR tanpa perlu menginstall Android Studio yang berat.
1. Install base SDK via `yay`:
   ```bash
   yay -S android-sdk android-sdk-cmdline-tools-latest android-sdk-platform-tools android-sdk-build-tools
   ```
2. **[PENTING]** Berikan akses `write` ke folder SDK agar Gradle bisa mendownload NDK atau komponen yang kurang secara otomatis tanpa error `not writable`:
   ```bash
   sudo chown -R $USER:$USER /opt/android-sdk
   ```
3. Terima semua lisensi SDK:
   ```bash
   yes | /opt/android-sdk/cmdline-tools/latest/bin/sdkmanager --licenses
   ```

### 🚀 Jalankan Local Build
Setelah Java 17 portable dan permission SDK sudah diatur, kamu bisa mem-build aplikasinya dengan:
```bash
eas build --platform android --local
```