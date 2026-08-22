# EAS Build Local - CachyOS Hybrid (Toolchain ext4 + Project NTFS)

`eas.json` berisi profile `development` (dev-client), `preview` (APK sideload `eas.json:12`), `production` (AAB Play Store).

### 1. Install EAS CLI

```bash
pnpm add -g eas-cli # atau npm install -g eas-cli
# sudah terinstall: eas-cli/21.4.0
```

### 2. Login

```bash
eas login # kamu sudah login
```

### 3. Jalankan Local Build

```bash
eas build --platform android --profile preview --local      # APK testing
eas build --platform android --profile production --local   # AAB Play Store
# iOS hanya di macOS + Xcode
eas build --platform ios --profile production --local
```

---

### Persyaratan Sistem - CachyOS (Hybrid)

Toolchain di `ext4` `/home/bal/App/android` (jangan di `/mnt/d` NTFS), project di `/mnt/d/Bal/Collage/Project/money-tracker`.

```
Filesystem: / (ext4) 22G Avail - untuk ~/.gradle cache
            /mnt/d (ntfs3) 29G Avail - untuk android/app/build
Toolchain:  jdks 308M + Sdk ~2.5GB setelah lengkap
Cache build: ~/.gradle 3-5GB + android/build 1.5-2.5GB -> 15GB cukup, 20GB aman
```

#### 1. Java 17 Portable (via curl, isolated dari Java 26 sistem)

Sistem punya `java-26-openjdk` default, EAS/RN 0.81 butuh **Java 17**. Pakai portable agar tidak konflik:

```bash
mkdir -p ~/App/android/jdks
curl -LO https://download.java.net/java/GA/jdk17.0.2/dfd4a8d0985749f896bed50d7138ee7f/8/GPL/openjdk-17.0.2_linux-x64_bin.tar.gz
tar xzf openjdk-17.0.2_linux-x64_bin.tar.gz -C ~/App/android/jdks
~/App/android/jdks/jdk-17.0.2/bin/java -version # harus 17.0.2
```

Jangan ekstrak ke `/mnt/d` NTFS - akan hilang `+x` permission. `eas.json` sudah di-fix hapus `env.JAVA_HOME: /mnt/d/...` dan pakai env dari shell (`eas.json:17` sekarang `"production": {}`).

#### 2. Android SDK Portable (via curl, tanpa yay/AUR)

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

#### 3. Env Local (source saat butuh, tidak permanen di `~/.zshrc`)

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

#### 4. Fix NTFS Project

```bash
chmod +x /mnt/d/Bal/Collage/Project/money-tracker/android/gradlew # NTFS hilang +x
# cache tetap di ~/.gradle (ext4) untuk performa, jangan pindah ke /mnt/d/.gradle
```

#### 5. Credentials Remote (EAS Managed)

```bash
eas credentials # Android > com.spendsense.app > EAS managed > generate new
# Setelah remote sukses, hapus lokal (sudah gitignored):
rm /mnt/d/Bal/Collage/Project/money-tracker/my-upload-key.keystore
```

### Jalankan Build

```bash
source ~/App/android/env.sh # wajib tiap terminal baru
export TMPDIR=/home/bal/tmp && mkdir -p $TMPDIR # penting: jangan pakai tmpfs /tmp (3.8G Avail), pakai ext4
cd /mnt/d/Bal/Collage/Project/money-tracker
pnpm install
eas doctor
eas build --platform android --profile preview --local      # APK ~92.8MB, ~18 menit pertama
eas build --platform android --profile production --local   # AAB
```

**Status terakhir (22 Aug 2026, CachyOS - BUILD SUCCESS):**

- `~/App/android/jdks/jdk-17.0.2:17.0.2` ✓
- `~/App/android/Sdk: cmdline-tools 12.0, platform-tools 37.0.1, platforms;android-35, build-tools;35.0.0, ndk;26.3.11579264` ✓ (`sdkmanager --list_installed`)
- `eas.json:17` `"production": {}` (hapus `JAVA_HOME:/mnt/d/...`)
- `android/gradlew` `+x` fixed untuk NTFS
- `eas build --platform android --profile preview --local --non-interactive` **BUILD SUCCESSFUL in 18m 29s, 613 tasks** `TMPDIR=/home/bal/tmp` (ext4, bukan `tmpfs /tmp` 3.8G)
- Artifact: `/mnt/d/Bal/Collage/Project/money-tracker/build-1787379070659.apk` **92.8 MB** ( `app-release.apk` ), `BUILD_EXIT_CODE:0`, keystore remote `FOFRDLtFSe` (Expo server)
- Cache: `/` `110G 94G 10G 91%` setelah build (`~4GB` Gradle cache di `~/.gradle`), `15GB cukup, 20GB aman` validated

Hapus `*.tar.gz`/`*.zip` di `~/App/android` (`326M`) dan `build-*.apk` lama jika sudah di-share untuk reclaim space.
