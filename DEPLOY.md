# EAS Build Local - CachyOS Hybrid (Toolchain ext4 + Project NTFS)

`eas.json` berisi 3 profile:

- `development`: dev-client (`expo-dev-client`), APK debug ~221MB, untuk hot reload + dev tools via Metro
- `preview`: APK release standalone ~93MB, log level `info`, untuk test sideload
- `production`: APK release ~121MB, log level `warn` (hanya warn/error), untuk test prod sebelum AAB Play Store

## 1. Install EAS CLI

```bash
pnpm add -g eas-cli
# sudah terinstall: eas-cli/21.4.0
```

## 2. Login

```bash
eas login # kamu sudah login
```

## 3. Jalankan Local Build

**Dev build** (hot reload + dev menu, butuh `pnpm dev` jalan):

```bash
eas build --platform android --profile development --local   # APK ~221MB debug
# install lalu: pnpm dev -> buka app di Pixel -> auto connect Metro
```

**Preview build** (standalone APK testing, tanpa Metro):

```bash
eas build --platform android --profile preview --local       # APK ~93MB, log info
```

**Production build** (APK prod test; ganti ke `buildType: "app-bundle"` + `distribution: "store"` di `eas.json` untuk AAB Play Store):

```bash
eas build --platform android --profile production --local    # APK ~121MB, log warn only
# iOS hanya di macOS + Xcode
eas build --platform ios --profile production --local
```

> **Penting:** Jangan pakai `expo start --dev-client` dengan APK preview/prod — hanya dev build yang connect ke Metro. Preview/prod = standalone, install langsung via `adb install`.

---

## Persyaratan Sistem - CachyOS (Hybrid)

Toolchain di `ext4` `/home/bal/App/android` (jangan di `/mnt/d` NTFS). Sesuaikan path project dengan lokasi workspace aktif (saat ini `/home/bal/workspace/project/money-tracker`, atau `/mnt/d/Bal/Collage/Project/money-tracker` pada setup NTFS lama).

```txt
Filesystem: / (ext4) 22G Avail - untuk ~/.gradle cache
            /mnt/d (ntfs3) 29G Avail - untuk android/app/build
Toolchain:  jdks 308M + Sdk ~2.5GB setelah lengkap
Cache build: ~/.gradle 3-5GB + android/build 1.5-2.5GB -> 15GB cukup, 20GB aman
```

### 1. Java 17 Portable (via curl, isolated dari Java 26 sistem)

Sistem punya `java-26-openjdk` default, EAS/RN 0.81 butuh **Java 17**. Pakai portable agar tidak konflik:

```bash
mkdir -p ~/App/android/jdks
curl -LO https://download.java.net/java/GA/jdk17.0.2/dfd4a8d0985749f896bed50d7138ee7f/8/GPL/openjdk-17.0.2_linux-x64_bin.tar.gz
tar xzf openjdk-17.0.2_linux-x64_bin.tar.gz -C ~/App/android/jdks
~/App/android/jdks/jdk-17.0.2/bin/java -version # harus 17.0.2
```

Jangan ekstrak ke `/mnt/d` NTFS - akan hilang `+x` permission. `eas.json` sudah bersih dari `env.JAVA_HOME` WSL path — `JAVA_HOME` disupply via `source ~/App/android/env.sh`.

### 2. Android SDK Portable (via curl, tanpa yay/AUR)

```bash
mkdir -p ~/App/android/Sdk/cmdline-tools
curl -LO https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip commandlinetools-linux-*_latest.zip -d /tmp/cmdline-tools
mv /tmp/cmdline-tools/cmdline-tools ~/App/android/Sdk/cmdline-tools/latest
# Fix jika terlanjur nested: mv ~/App/android/Sdk/cmdline-tools/latest/cmdline-tools/* ~/App/android/Sdk/cmdline-tools/latest/ && rmdir .../cmdline-tools

yes | ~/App/android/Sdk/cmdline-tools/latest/bin/sdkmanager --licenses
~/App/android/Sdk/cmdline-tools/latest/bin/sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" "ndk;26.3.11579264"
# verifikasi: sdkmanager --list_installed harus ada 4 paket di atas
```

Jangan taruh SDK di `/mnt/d` NTFS atau `/opt/android-sdk` - pakai `~/App/android/Sdk` di ext4.

### 3. Env Local (source saat butuh, tidak permanen di `~/.zshrc`)

Toolchain di `~/App/android` (`ext4`) agar tidak ganggu `java-26-openjdk` default sistem. Buat file `~/App/android/env.sh`:

```bash
# ~/App/android/env.sh
export JAVA_HOME=/home/bal/App/android/jdks/jdk-17.0.2
export ANDROID_HOME=/home/bal/App/android/Sdk
export ANDROID_SDK_ROOT=/home/bal/App/android/Sdk
export PATH=$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH
```

Cara pakai (tiap terminal mau build):

```bash
source ~/App/android/env.sh
# output: ✓ EAS env loaded: JAVA_HOME=... | java=openjdk version "17.0.2"
java -version # harus 17.0.2
sdkmanager --version # 12.0
```

> Tidak ditaruh di `~/.zshrc`/`~/.bashrc` agar `java -version` default tetap `26.0.2` saat tidak build. File `env.sh` sudah ada dan tested `env.sh:1`.

### 4. Fix Permission (khusus jika project berada di partisi NTFS)

```bash
chmod +x <PROJECT_DIR>/android/gradlew # NTFS hilang +x (tidak perlu jika project sudah di ext4)
# cache tetap di ~/.gradle (ext4) untuk performa, jangan pindah ke /mnt/d/.gradle
```

### 5. Credentials Remote (EAS Managed)

```bash
eas credentials # Android > dev.blly.verdant > EAS managed > generate new
# Setelah remote sukses, hapus lokal (sudah gitignored):
rm <PROJECT_DIR>/my-upload-key.keystore
```

## Jalankan Build

```bash
source ~/App/android/env.sh # wajib tiap terminal baru
export TMPDIR=/home/bal/tmp && mkdir -p $TMPDIR # penting: jangan pakai tmpfs /tmp (3.8G Avail), pakai ext4
cd /home/bal/workspace/project/money-tracker
pnpm install
eas doctor

# Pilih salah satu:
eas build --platform android --profile development --local # dev ~221MB, ~12m dengan cache
eas build --platform android --profile preview --local     # preview ~93MB, ~11m dengan cache
eas build --platform android --profile production --local  # prod ~121MB, ~14m dengan cache
```

**Strategi cache:**

- JS-only fix (`.ts`/`.tsx`): `rm -rf node_modules/.cache/metro /home/bal/tmp/bal` lalu build **tanpa** `--clear-cache` (~11-14 menit, reuse `~/.gradle`)
- Native/config change (`app.json`, `babel.config.js`, deps): `--clear-cache` (~18 menit cold)
- Verify fix masuk bundle sebelum install: `unzip -p build-*.apk assets/index.android.bundle | grep -q "app_pin_hash" && echo FIX_INCLUDED`

**Organize artifact ke `builds/`:**

```bash
mkdir -p builds
mv build-<timestamp>.apk builds/verdant-dev.apk     # development profile
mv build-<timestamp>.apk builds/verdant-preview.apk # preview profile
mv build-<timestamp>.apk builds/verdant-prod.apk    # production profile
```

**Status terakhir (22 Aug 2026, CachyOS - BUILD SUCCESS):**

- `~/App/android/jdks/jdk-17.0.2:17.0.2` ✓
- `~/App/android/Sdk: cmdline-tools 12.0, platform-tools 37.0.1, platforms;android-35, build-tools;35.0.0, ndk;26.3.11579264` ✓ (`sdkmanager --list_installed`)
- `eas.json:20` `"production": { distribution: internal, buildType: apk, EXPO_PUBLIC_LOG_LEVEL: warn }` (APK test, bukan AAB)
- `expo-dev-client@~6.0.21` installed untuk development profile (SDK 54 compatible; `57.x` fail `OptimizedRecord`)
- Preview APK `spendsense-preview.apk 93M` ✓ (`app_pin_hash` + `hasTimedOut` + `index.tsx` redirect verified via `unzip grep`)
- Dev APK `spendsense-dev.apk 222M` ✓ (BUILD SUCCESSFUL in 12m, 538 tasks, dev-client connect Metro)
- Prod APK `spendsense-prod.apk 121M` ✓ (BUILD SUCCESSFUL in 14m 9s, 881 tasks, logcat bersih: no Invalid key/Unmatched/FATAL)
- Semua artifact diorganize di `builds/` folder, project root bersih
- Cache: `/` `110G 97G 7G 94%` — perlu cleanup berkala (`~/.gradle 9.7G`, `~/.cache 6.5G`) jika Avail <5G

Hapus `*.tar.gz`/`*.zip` di `~/App/android` (`326M`) dan APK lama di `builds/` yang sudah tidak dipakai untuk reclaim space.

## Distribusi end-user: Obtainium

Badge di README (`docs/assets/obtainium-badge.png`, disalin dari repo Obtainium `assets/graphics/badge_obtainium.png` — jangan hotlink) mengarah ke redirect resmi Obtainium:

```text
https://apps.obtainium.imranr.dev/redirect?r=obtainium://app/<url-encoded JSON>
```

Config JSON yang di-prefill (di-encode penuh di URL pada badge README):

```json
{
  "id": "dev.blly.verdant",
  "url": "https://github.com/bal16/verdant",
  "author": "bal16",
  "name": "Verdant",
  "additionalSettings": "{\"apkFilterRegEx\":\"^verdant-[0-9]+\\\\.[0-9]+\\\\.[0-9]+(-rc\\\\.[0-9]+)?\\\\.apk$\"}"
}
```

Catatan:

- Regex hanya menerima `verdant-<version>.apk` / `verdant-<version>-rc.N.apk` (signed release) dan menolak fallback `*-debug.apk`.
- Klik badge membuka dialog konfirmasi Add App di Obtainium — bukan install otomatis penuh. Setelah user konfirmasi sekali, update berikutnya bisa otomatis dari Obtainium.
- Prerelease (`-rc`) tetap perlu toggle include prereleases di pengaturan aplikasi Obtainium milik user; default-nya Obtainium hanya melacak rilis stabil.
- Self-badge tidak perlu listing di direktori Obtainium. Redirect page pihak Obtainium membawa analytics/ad script — pilihan sadar untuk kemudahan link dari GitHub.

## Konvensi versionCode

Android memutuskan update/downgrade dari integer `versionCode`, bukan dari string `version`. Karena itu `versionCode` **tidak di-increment manual berurutan** (angka urut manual rawan tabrakan saat dua branch/release berjalan paralel), melainkan **diturunkan deterministik dari versionName**:

```text
versionCode = major*1_000_000 + minor*10_000 + patch*100 + stage
stage: alpha.N = N (1-29), beta.N = 30+N, rc.N = 60+N, final = 90
```

Contoh: `0.2.0-rc.1` → `20061`, `0.2.0-rc.2` → `20062`, `0.2.0` → `20090`, `0.2.1-alpha.1` → `20101`.

- Script: `scripts/set-android-version-code.mjs` — jalankan setelah bump `version` di `app.json`/`package.json` untuk menyinkronkan `app.json`. Workflow rilis menjalankannya lagi setelah `expo prebuild`, jadi APK yang terbit selalu memakai nilai turunan.
- Jangan edit `versionCode` manual. Mengubah semver saja cukup; urutan code dijamin monoton selama versi tidak pernah turun.
- Riwayat: rilis awal sampai `0.2.0-rc.2` memakai code manual kecil (`1`, lalu `2`). Nilai turunan (`>= 10090`) jauh di atasnya, jadi jalur upgrade tetap monoton.
