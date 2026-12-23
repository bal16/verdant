# Laporan Rekomendasi Pengganti Komponen UI SpendSense

Status: laporan rekomendasi 15 Desember 2026; batch implementasi 15 Desember telah menerapkan banyak nomor di bawah (lihat addendum status 2026-12-16). Nomor yang tidak disebut dalam addendum sebagai selesai berarti belum dikerjakan, dikerjakan sebagian, atau disengaja ditunda — bukan berarti sudah beres.
Tanggal: 15 Desember 2026. Addendum status: 16 Desember 2026.
Basis: audit kode semua screen, verifikasi visual di device lewat scrcpy virtual display, `DESIGN.md`, dan referensi eksternal terverifikasi di akhir laporan.
Mode: antislop DURING. Dial desain: ENERGY 1 / RHYTHM 1 / MOTION 1, yaitu tenang, seragam, motion pendek. Arah visual tetap Obsidian and Emerald: emerald untuk income dan primary, rose untuk expense, destructive hanya untuk aksi bahaya, satu hero number per screen, border hairline bukan shadow, semua nominal tabular-nums.

Cara membaca laporan: tiap rekomendasi punya nomor. Sebutkan nomor yang disetujui, nomor itu yang dikerjakan. Nomor yang tidak disebut tidak disentuh.

Prinsip pengganti yang berlaku untuk semua rekomendasi:

1. Satu layar satu focal point. Hero balance atau hero nominal yang paling besar. Sisanya menurun bobotnya.
2. List datar, bukan kartu bertumpuk. Pemisah hairline menggantikan border card per baris.
3. Satu aksi satu kontrol. Baris setting tidak membungkus switch kedua di dalamnya.
4. Status tidak hanya warna. State terpilih selalu punya check, label, bobot teks, atau icon selain tint.
5. Privasi konsisten. Bila saldo disembunyikan, semua tempat yang menampilkan saldo ikut tersamar, tanpa kecuali chip.
6. Token semantik dan i18n. Tidak ada hex hardcode dan tidak ada teks Inggris lepas di UI selain label akses yang memang berbahasa Inggris.
7. Target sentuh minimal 44px untuk semua kontrol, 48px untuk kontrol primer.

## Addendum status implementasi (2026-12-16)

Snapshot kode pada saat addendum ini ditulis, sebelum perbaikan Docs Win yang sedang berjalan di sesi paralel mendarat. Item di kelompok parsial/pending sengaja tidak ditandai selesai.

- **Sudah diterapkan:** A3 `EmptyState`, A5 (sebagagian besar: teks budget/preferences lewat i18n, versi dari config, token `--warning`), B2 chip wallet yang termask rapi + chip All + fade, B3 baris transaksi tanpa duplikasi nama/kategori, C1 `MonthNavigator`, C3 `FilterPill` + radio list, C4 ringkasan hasil search/filter, D2 dalam varian tren 8 minggu (tab Trends kini berisi tren sungguhan; keputusan 2026-12-16: item tren 6 bulan ditutup sebagai superseded), F1 baris wallet/kategori datar, F2 tombol tambah berlabel di header, G2 tema tiga segmen, G3 `SettingRow` tunggal + warna switch emerald pada titik pakai, G4 Danger Zone, H2 (tidak ada lagi long-press sebagai satu-satunya jalan hapus PIN), I1 onboarding 3 step, I2 affordance terpilih dengan check, I5 demo toggle sebagai `SettingRow` + token warning, J1 tombol quick-add terangkat ber-ring dengan label “Tambah” sampai transaksi pertama tersimpan.
- **Diterapkan sebagian:** A1 `ListRow` sudah dipakai list utama, tetapi baris wallet onboarding masih berupa kartu dengan tombol trash terpisah (I3); A4 `SegmentedControl` bersama sudah ada, tetapi Analytics tetap memakai `Tabs`; C2 wajah barunya (`DateFieldSheet` bottom sheet) sudah dipakai, sedangkan modal tengah lama `components/ui/date-picker.tsx` masih tersisa sebagai dead code; D1 donut+legend sudah tersinkron dan bisa drill-down, tetapi belum ada share-bar tipis dan persen di pusat donut; D3 meter 10 segmen yang jujur melewati 100% sudah dipakai, tanpa marker/hatch khusus; E3 saldo chip + tombol swap sudah ada dengan keputusan privasi: saldo mengikuti mask `isBalanceHidden` bahkan di form; E4 baris tanggal/catatan selebar konten sudah dipakai; E5 segmen tipe dengan icon + tint lembut sudah dipakai; F3 hint saldo read-only sudah ada, fieldnya masih tampak seperti input disabled; G1 jujur (badge Coming Soon, tanpa switch palsu/tombol Google) tetapi UserCard/SyncCard masih berbentuk kartu; H1 bagian lock screen selesai (`PinDotsInput` + hidden input + auto-submit), sheet PIN di Settings belum disamakan; J2 tombol retry startup sudah ada, tetapi pesan error mentah dan warna hardcode masih tersisa.
- **Digantikan implementasi berbeda:** E2 tidak dibuat `CategoryPickerSheet` — CategorySelector kini menampilkan semua kategori tipe aktif terurut frekuensi pakai dengan badge check; E6 numpad sudah datar tanpa border permanen dengan hint akses long-press, tanpa tombol hapus-semua eksplisit.
- **Belum dikerjakan / ditunda:** A2 `ScreenHeader` tunggal; B1 strip ringkasan Masuk/Keluar/Neto di Dashboard (chart palsu sudah dihapus, stripnya belum ditambahkan); share-bar dan persen pusat donut pada D1.
- **Pending sebagai pekerjaan Docs Win yang sedang berjalan:** D4 sumber bulan BudgetsView (judul sudah mengikuti bulan terpilih, data budget belum difilter per bulan), E1 visibilitas baris kategori pertama pada device kecil (perlu bukti screenshot/fix layout), sisa H1 pada sheet PIN Settings, dan sisa J2 (error mentah + hardcode startup).

**Keputusan grilling 2026-12-16 (mengikat untuk tindak lanjut docs/kode):** E2 dan E6 ditutup sebagai selesai-digantikan oleh implementasi alternatif yang sudah shipped. B1, A2, D1, I3, dan I4 ditunda sebagai backlog pasca-v1.0 di `docs/todo/planned.md`, bukan defect rilis. Target implementasi yang disepakati tetapi belum shipped (terlacak di `docs/todo/in-progress.md`): kelengkapan search dalam periode aktif + label scope dinamis (nama bulan / rentang aktual), persistensi preferensi hide saldo, pola hybrid PIN Settings (dots per field + auto-advance + Save eksplisit), dan polish startup user-visible dengan error mentah disembunyikan.

Kanon produk saat ini mengikuti PRD + `docs/features/` yang sudah diselaraskan dengan perilaku App Win di atas; laporan ini dipertahankan sebagai dasar rekomendasi dan catatan keputusan desainnya.

## Addendum status implementasi (2026-12-23)

- **H1 selesai penuh:** masuk PIN sekarang seragam lewat `PinCellsInput` (`components/app-lock/pin-cells-input.tsx`) di App Lock, Set PIN, dan Change PIN. Sel OTP tersamar dirender di atas satu input secure tersembunyi (paste, autofill, dan keyboard fisik tetap jalan), dengan auto-advance antar-field di sheet Settings dan Save/Change eksplisit. `PinDotsInput` tidak lagi dipakai.

## Ringkasan temuan paling terlihat user

1. Header Transactions meluber keluar layar. Chevron bulan berikutnya terpotong dan icon filter hanya terlihat sliver di tepi kanan, bukti visual dan penyebab kode di `app/(tabs)/transactions.tsx:101-147`.
2. Label kategori di Add Transaction terpotong di batas bawah area scroll, tertutup tepi atas numpad, terlihat pada mode tambah dan edit.
3. Kartu saldo Dashboard menyisakan void kosong besar karena AreaChart satu titik tidak terlihat, sementara chip wallet tetap menampilkan saldo terang saat hero balance tersamar.
4. Hampir semua list memakai kartu rounded-2xl dengan icon di dalam kotak tint. Semua baris berbobot sama sehingga hierarki hilang.
5. Tiga metode input PIN tampil bersamaan di App Lock: titik PIN, field TextInput terlihat, numpad custom, ditambah tombol Unlock manual.

## A. Fondasi global

### A1. Pengganti semua kartu baris menjadi ListRow datar

Sekarang: `TransactionCard`, `CategoryCard`, baris wallet di `app/wallets.tsx`, baris kategori di `app/categories.tsx:35-69`, dan kartu budget masing masing memakai card berborder rounded-2xl plus icon di dalam kotak tint.

Masalah user: semua baris terlihat sama penting. Halaman terasa seperti tumpukan kartu kecil, bukan daftar yang bisa discan cepat. Icon di dalam kotak adalah container ketiga untuk satu baris informasi.

Ganti dengan `ListRow`:

1. Tanpa border card dan tanpa background card. Pemisah antar baris hairline `border-border` 1px sesuai `DESIGN.md:240`.
2. Icon monochrome 20 sampai 24px langsung di kiri, tanpa kotak tint. Warna icon mengikuti kategori bila kategori memang punya warna data, selain itu foreground atau muted.
3. Kolom tengah flex-1 berisi nama satu baris dan subtitle satu baris. Subtitle hanya tampil bila isinya beda informasi dari nama.
4. Kolom kanan rata kanan berisi nominal tabular atau nilai teks. Warna nominal hanya emerald dan rose untuk income dan expense sungguhan. Nominal tersamar tampil netral.
5. Seluruh baris tetap Pressable bila bisa diketuk, dengan `active:scale-[0.98]` dan latar pressed sesaat. Radius besar hanya pada container grup bila grup dibungkus satu card di screen Settings, mengikuti pola card grup yang sudah ada.

Dipakai di: Recent Dashboard, list Transactions, kategori Analytics, daftar Wallets, daftar Categories, daftar onboarding versi ramping, dan isi grup Settings.

Alasan: R-11 radius sebagai hierarki, R-14 variasi menurut hierarki isi, nested boxes di skill antislop-ui, dan referensi pola satu daftar transaksi bersih Monarch di bagian referensi.

Prioritas: P0 fondasi. Sekali komponen jadi, empat screen ikut membaik.

### A2. Pengganti header empat pola menjadi satu ScreenHeader

Sekarang: Dashboard judul kiri, Analytics dan Settings judul tengah, Transactions tanpa judul, Wallets dan Categories memakai back arrow sendiri.

Ganti dengan pola satu header per screen:

1. Screen tab: judul rata kiri ukuran konsisten, aksi kanan maksimal satu icon button 44px.
2. Screen stack dengan back: back arrow 44px di kiri, judul di sebelahnya, aksi teks di kanan bila ada aksi primer.
3. Screen bulan seperti Transactions dan Analytics tidak memakai judul teks terpisah. MonthNavigator pada rekomendasi C1 menjadi header resminya.

Prioritas: P1, murah karena hanya penataan layout.

### A3. Pengganti empty state teks polos menjadi EmptyState bersama

Sekarang: tiap list menggambar teks tengah sendiri sendiri ditambah tombol yang beda beda. Keadaan error sudah ada pola banner plus Retry yang bagus dan dipertahankan.

Ganti dengan komponen `EmptyState` berisi icon relevan, judul satu baris, subtitle satu baris bila perlu, dan satu tombol primer atau outline sesuai konteks. Dipakai di Dashboard, Transactions, Analytics, Budgets, Wallets, Categories. Icon digambar dari domain uang sungguhan seperti wallet kosong atau koin, bukan sparkles generik, sesuai R-04.

Prioritas: P1.

### A4. Pengganti tiga segmented control menjadi satu SegmentedControl

Sekarang: Tabs UI di Analytics, switch custom tiga warna di Add Transaction, tab custom di onboarding kategori. Bentuk aktif dan warna aktif semuanya beda.

Ganti dengan satu komponen turunan pola Tabs yang ada: track muted, segmen aktif card dengan border hairline, teks semibold, haptics selection, target minimal 44px. Warna penuh hanya dipakai bila segmen adalah nominal itu sendiri, bukan untuk pilihan tipe.

Prioritas: P1.

### A5. Bersihkan teks dan warna hardcode ke i18n dan token

Sekarang yang terlihat user: `Spent`, `Remaining:`, `Overbudget:` di `components/budgets/budget-card.tsx`. Teks `(Updating...)` dan `Last updated:` di preferences. `Version 1.0.0` manual di Settings. Warna hex spinner, placeholder PIN, dan amber di luar palet emerald rose netral.

Ganti:

1. Semua teks lewat `t()` dengan key ditambahkan ke locale en dan id.
2. Warna komponen lewat token semantik atau `useThemeColor`.
3. Hue warning diberi token sendiri di `global.css` untuk light dan dark, atau status peringatan memakai rose dengan label teks. Keputusan token warning perlu satu baris alasan tertulis di `DESIGN.md` bila ditambahkan.
4. Versi aplikasi dibaca dari config aplikasi, bukan string manual.

Prioritas: P1, sebagian P0 bila teks muncul di layar utama Budget.

## B. Dashboard

### B1. Pengganti AreaChart nominal mentah menjadi BalanceSummary

Sekarang: `components/dashboard/unified-balance-card.tsx:83` memplot nominal transaksi mentah. Expense dan income sama sama naik, sehingga chart mudah dibaca sebagai pertumbuhan saldo padahal bukan.

Ganti dengan `BalanceSummary` di dalam kartu hero:

1. Baris pertama tetap satu hero number total saldo atau saldo wallet terpilih, 32px ke atas tabular.
2. Baris kedua satu strip ringkasan periode terpilih: Masuk bulan ini emerald, Keluar bulan ini rose, Neto tabular netral. Label pendek lewat i18n.
3. Chart garis hanya dikembalikan bila datanya saldo kumulatif per hari sungguhan dan titiknya minimal 7. Di bawah itu strip teks di atas sudah menjawab pertanyaan "bulan ini bagaimana" tanpa grafik palsu.

Referensi: Copilot menonjolkan net worth satu angka dan arah budget per kategori. Monarch menampilkan arus masuk dan keluar sebagai reports. Strip ini mengambil pola datanya, bukan tampilan visualnya.

Prioritas: P0.

### B2. Pengganti chip wallet hero menjadi WalletChips

Sekarang: chip horizontal nama plus saldo dua baris. Masalah terbukti visual: saldo chip tetap terang saat balance hidden aktif di `components/dashboard/unified-balance-card.tsx:151`, chip ketiga terpotong di tepi tanpa isyarat scroll, dan descender huruf terpotong.

Ganti dengan satu baris chip yang lebih pendek:

1. Isi chip: icon wallet 16px, nama satu baris, saldo satu baris kecil tabular. Tinggi chip mengikuti teks secara alami, line-height longgar agar descender tidak terpotong.
2. Saldo chip ikut aturan mask yang sama dengan hero dalam semua kondisi.
3. Pilihan Semua selalu ada sebagai chip pertama berlabel eksplisit lewat i18n, sehingga melepas pilihan wallet tidak lagi harus mengetuk chip yang sama dua kali.
4. State terpilih ditambah check icon kecil atau teks semibold, bukan tint saja.
5. Isyarat scroll horizontal: fade gradient di tepi kanan atau chip terakhir separuh terlihat dengan sengaja dan bisa diketuk untuk membuka daftar wallet penuh. Pola separuh terlihat sekarang terasa seperti bug potong, pola fade terasa seperti undangan geser.

Prioritas: P0 untuk mask saldo. P1 untuk sisanya.

### B3. Rapikan baris transaksi duplikat

Sekarang: nama transaksi dan kategori sering teks yang sama dua baris, terlihat pada Food and Drinks.

Ganti mengikuti ListRow A1: baris pertama notes bila ada, selain itu nama kategori. Baris kedua berisi wallet asal, atau rute transfer untuk transfer, atau tanggal bila relevan. Nominal tersamar tampil netral tanpa warna tipe.

Prioritas: P1, ikut selesai bersama A1 dan B2.

## C. Transactions

### C1. Pengganti header bulan dan filter menjadi MonthNavigator

Sekarang: grup chevron dan MonthPicker di `app/(tabs)/transactions.tsx:101-147` meluber keluar layar pada device uji. Icon filter berada di luar area terlihat.

Ganti dengan `MonthNavigator` bersama untuk Transactions dan Analytics:

1. Struktur satu baris: chevron kiri Button ghost icon 44px, area tengah `flex-1 min-w-0` berisi label bulan satu baris rata tengah, chevron kanan 44px.
2. Label bulan terpotong ellipsis bila sempit, bukan mendorong tombol keluar layar.
3. Label bulan bisa diketuk membuka MonthSheet rekomendasi C2.
4. Di Transactions, tombol filter adalah elemen terpisah sesudah MonthNavigator dengan pergantian C3.
5. Chevron kanan menuju bulan depan yang kosong tetap boleh, tetapi bila bulan tujuan kosong tampilkan empty state yang sudah bagus. Pemakaian pertama yang sampai ke bulan kosong mendapat tombol tambah transaksi di empty state.

Prioritas: P0. Ini bug fungsional yang terverifikasi visual, bukan selera.

### C2. Pengganti modal tengah pemilih tanggal menjadi daftar sheet bawah

Sekarang: `components/ui/date-picker.tsx:27-44` memakai Modal tengah dengan shadow besar dan teks Cancel hardcoded. Pola ini bertabrakan dengan `DESIGN.md:241` yang menetapkan picker sebagai bottom sheet.

Ganti dengan pembungkus feature di atas Calendar yang sudah ada: sheet bawah berisi grid kalender untuk tanggal dan grid bulan untuk bulan, satu tombol tutup i18n, tanpa fork internal primitive AniUI. Hasilnya satu gestur bawah yang konsisten dengan WalletSheet, BudgetSheet, dan CategorySheet yang sudah memakai pola sama.

Prioritas: P1.

### C3. Pengganti Select di filter dan dot merah menjadi FilterPill dan radio list

Sekarang: `components/transactions/transaction-filter-sheet.tsx` memakai tiga Select dropdown di dalam sheet. Di header, filter aktif hanya dot merah kecil tanpa jumlah.

Ganti dengan dua komponen:

1. `FilterPill` di header Transactions: Button outline berisi icon filter dan teks jumlah filter aktif bila ada, misalnya terjemahan dari pola "Filter" plus angka aktif. Tanpa filter aktif tampil icon dan label filter saja.
2. Isi sheet menjadi radio list satu kelompok per baris dengan checkmark emerald, meniru persis pola bahasa dan mata uang di Preferences yang sudah enak dipakai. Baris minimal 48px, satu ketuk memilih, tombol Terapkan dan Atur ulang tetap di footer sheet.

Alasan: satu pola daftar pilihan di seluruh aplikasi, R-39 affordance dan nama akses yang jelas, referensi daftar transaksi Monarch yang bisa difilter tanpa menu bertumpuk.

Prioritas: P0 untuk keterlihatan tombol filter sesudah C1. P1 untuk isi sheet.

### C4. Pertahankan search, tambahkan ringkasan hasil

Field Search transactions yang baru sudah benar arahnya dan dipertahankan. Tambahan kecil: saat search atau filter aktif, tampilkan satu baris hasil berupa jumlah dan total keluar hasil tersebut dalam satuan tabular, memakai SummaryStrip mini dari B1. User yang memfilter makan siang tidak perlu menjumlah sendiri.

Prioritas: P2.

## D. Analytics dan Budgets

### D1. Pengganti donut statis menjadi DonutLegend sinkron

Sekarang: PieChart di `app/(tabs)/analytics.tsx:133` tidak bisa disentuh, tanpa label, dan ring satu kategori memenuhi lingkaran penuh. Baris kategori di bawahnya sudah bisa diketuk untuk drill down ke Transactions terfilter, perilaku bagus yang dipertahankan.

Ganti dengan `DonutLegend`:

1. Sentuh segmen donut atau baris legend, keduanya highlight bersamaan lewat satu state kategori terpilih.
2. Baris legend berisi dot warna kategori, nama, jumlah transaksi, persen share, dan nominal tabular. Tambahkan share bar tipis 3px di bawah teks sebagai isyarat proporsi kedua selain donut.
3. Pusat donut menampilkan total spent periode yang sama seperti sekarang, dan saat kategori terpilih pusatnya berganti menampilkan nominal dan persen kategori itu.
4. Bila hanya satu kategori, donut diganti satu baris dominan 100 persen. Menggambar lingkaran penuh untuk satu kategori tidak memberi informasi.
5. Ketuk baris tetap drill down ke Transactions dengan filter kategori dan bulan yang sama, seperti perilaku sekarang di `app/(tabs)/analytics.tsx:71-75`.

Alasan: referensi reports Copilot dan Monarch yang visual dan daftar selalu tersambung. Rule R-31: donut ada untuk proporsi, legend ada untuk membaca angka, sentuhan menghubungkan keduanya.

Prioritas: P0 untuk keterbacaan, P1 untuk sinkronisasi sentuh bila waktu terbatas.

### D2. Bereskan nama tab Trends

Sekarang tab bernama trends tetapi isinya donut kategori, tanpa dimensi waktu.

Dua pilihan jujur, satu perlu dipilih owner:

1. Tambahkan grafik tren asli 6 bulan terakhir berupa bar pengeluaran per bulan dengan baris bulan berjalan disorot. Tab trends menjadi benar namanya. Data tersedia dari total per bulan, biaya implementasi sedang.
2. Ganti label tab menjadi Spending lewat i18n. Biaya nol, janji nama sesuai isi.

Rekomendasi laporan: pilihan 2 dulu bila jadwal ketat, pilihan 1 sebagai peningkatan berikutnya. Jangan biarkan nama trends tanpa tren.

Prioritas: P1.

### D3. Pengganti progress budget menjadi BudgetProgress yang jujur

Sekarang: bar dicap 100 persen sedangkan teks persen bisa lebih, baris 50 dan 60 di `components/budgets/budget-card.tsx`. Warna amber hardcode di luar palet.

Ganti dengan `BudgetProgress`:

1. Track penuh lebar baris dengan marker garis tegas di posisi 100 persen.
2. Isi normal emerald sampai batas kebutuhan. Melewati 70 persen memakai token warning, melewati 100 persen segmen lanjutannya rose dengan pola hatch atau garis miring kecil agar kelebihan tetap terbaca sebagai panjang, bukan warna saja.
3. Teks persen dan teks sisa atau lebih memakai i18n, tabular, dan tetap tampil sebagai teks penuh bukan hanya warna.
4. Kartu budget mengikuti ListRow A1 versi kaya: baris nama dan nominal di atas, BudgetProgress di bawah, tanpa icon kotak tint.

Catatan data dari uji visual: budget Food and Drinks tampil Rp0 spent padahal ada transaksi kategori itu hari ini. Perlu reproduksi ke query totalSpent sebelum menyimpulkan bug. Komponen baru tidak menyelesaikan masalah data.

Prioritas: P1.

### D4. Samakan sumber bulan BudgetsView dengan tab Trends

Sekarang BudgetsView selalu memakai bulan berjalan dari `new Date()`, sedangkan Trends memakai bulan terpilih. Dua tab bersebelahan bisa menampilkan dua bulan berbeda tanpa isyarat kuat.

Ganti: BudgetsView menerima bulan terpilih dari parent yang sama, atau judul bulan menjadi bagian dari header bersama di kedua tab. Sumber bulan cukup satu.

Prioritas: P1.

## E. Add Transaction

### E1. Perbaiki lipatan kategori dan numpad

Sekarang: ScrollView di `app/add-transaction.tsx:107` tanpa padding bawah konten, label kategori terpotong di tepi atas numpad pada mode tambah maupun edit.

Ganti dengan penataan ulang ruang dalam satu perubahan:

1. Konten scroll diberi padding bawah konten yang cukup agar baris kategori bisa discroll penuh terlihat.
2. Hero nominal dipadatkan secukupnya: padding vertikal dikurangi, baris date dan note tetap 44px.
3. Hasil akhir yang diterima: seluruh baris kategori pertama, termasuk label lengkapnya, terlihat tanpa scroll pada tinggi layar device uji 1080x2400.

Prioritas: P0, terverifikasi visual.

### E2. Pengganti lipatan 4 kategori dan teks More menjadi CategoryPickerSheet

Sekarang: hanya 4 kategori awal yang tampil menurut urutan data, sisanya di balik teks More tanpa chevron di `components/transactions/category-selector.tsx`. Blok render nama dan blok lipatan adalah kode duplikat.

Ganti dengan:

1. Permukaan form menampilkan grid kategori tersering dipakai dalam dua baris penuh, diurutkan frekuensi dan terakhir dipakai, bukan urutan database.
2. Satu tombol Semua kategori membuka `CategoryPickerSheet` bottom sheet berisi grid semua kategori tipe aktif, dicari bila daftar panjang, satu ketuk memilih dan menutup sheet.
3. Satu fungsi render dipakai untuk grid permukaan dan grid sheet.
4. Kategori terpilih memakai check icon kecil di sudut icon tile selain border emerald.

Referensi: kategori adalah identitas utama transaksi di Copilot, sehingga pemilihan kategori adalah momen yang layak mendapat permukaan besar, bukan lipatan teks kecil.

Prioritas: P1.

### E3. Pengganti chip wallet tanpa saldo dan transfer dua daftar

Sekarang: WalletSelector hanya nama dan icon. Mode transfer menampilkan dua daftar identik untuk dari dan ke wallet.

Ganti dengan:

1. Chip wallet berisi nama dan saldo kecil tabular di bawah nama. Saldo mengikuti mask privasi bila fitur sembunyikan saldo aktif pada konteks yang relevan. Waktu input transaksi, menampilkan saldo sumber dana membantu keputusan, jadi pertahankan perilaku tampil saldo di form ini secara sadar dan tuliskan alasannya.
2. State terpilih ditambah check icon, bukan tint saja.
3. Mode transfer memakai susunan Dari wallet, tombol swap melingkar di tengah yang menukar nilai, Ke wallet. Wallet asal yang sama dinonaktifkan di daftar tujuan dengan opacity dan label akses penjelas.

Prioritas: P1. Tata letak swap adalah P2 yang murah bila E3 sudah disentuh.

### E4. Rapikan baris tanggal dan catatan menjadi MetaRow

Sekarang: kontainer dipatok lebar `w-72`, tanggal format `en-US` hardcode, picker membuka modal tengah.

Ganti dengan `MetaRow` selebar konten: tombol tanggal 44px berisi label tanggal manusiawi menurut locale settings dengan icon kalender kecil, dan field catatan flex-1 tanpa ikon pensil di dalam field. Tanggal membuka MonthSheet atau DateSheet dari C2. Leon format tanggal mengikuti bahasa aktif seperti label bulan di Transactions.

Prioritas: P1. Uji bentrok keyboard sistem Android dengan numpad custom termasuk dalam item ini: ketuk catatan tidak boleh menutup numpad secara acak. Satu model keyboard dipilih dan diuji di device.

### E5. Pengganti segmen warna penuh menjadi tipe dengan icon

Sekarang: segmen terpilih menutupi seluruh blok dengan rose atau emerald pekat di `app/add-transaction.tsx:80-88`, teks expense memakai putih hardcode sedangkan segmen lain memakai foreground token.

Ganti mengikuti A4: segmen aktif tint lembut, label semibold, dan icon kecil relevan per tipe, panah keluar untuk expense, panah masuk untuk income, swap horizontal untuk transfer. Alasan icon ditulis di laporan komponen: membedakan tipe bukan hanya oleh hue merah hijau. Warna nominal di AmountDisplay tetap penuh emerald dan rose karena di situlah warna memang membawa makna arah uang.

Prioritas: P2.

### E6. Perkecil bobot visual numpad

Sekarang: tiap tombol numpad adalah kartu berborder rounded-2xl. Tombol decimal untuk non-IDR yang baru ditambahkan dipertahankan, kunci `00` untuk IDR dipertahankan.

Ganti: tombol datar tanpa border permanen, latar muncul saat pressed, skala tekan 0.95 seperti sekarang. Tambahkan isyarat kecil bahwa menahan backspace menghapus semua, atau tombol hapus semua eksplisit berlabel i18n di sudut numpad. Gesture tekan lama tanpa isyarat tidak memenuhi affordance.

Prioritas: P2. Area sentuh 64px sekarang sudah bagus dan tidak diubah ukurannya.

## F. Wallets dan Categories

### F1. Samakan baris wallet dan kategori dengan ListRow

Sekarang: baris wallet di `app/wallets.tsx` dan baris kategori di `app/categories.tsx:35-69` sama sama kartu rounded-2xl, icon kotak tint, dan icon pensil 18px dekoratif di kanan bawah yang terlihat seperti tombol terpisah padahal seluruh baris sudah bisa diketuk.

Ganti mengikuti A1: baris datar, trailing chevron kecil atau kosong, nominal wallet rata kanan tabular dan ikut mask. Icon pensil dihapus. Ikon kategori tetap memakai warna kategorinya karena warna adalah data kategori, tetapi tanpa kotak tint berlapis, cukup icon berwarna di atas background transparan atau tile sangat tipis satu lapis.

Prioritas: P1, selesai bersama A1.

### F2. Jadikan aksi tambah terlihat sebagai aksi

Sekarang: tambah wallet dan tambah kategori hanya icon plus ghost di header. Padahal aksi ini adalah aksi utama screen kelola.

Ganti: tombol teks kecil di kanan header berisi icon plus dan label i18n Tambah wallet atau Tambah kategori, atau tombol outline full width di bawah daftar seperti pola onboarding. Rekomendasi laporan: tombol teks di header, minimal 44px tinggi, agar daftar pendek tetap bersih.

Prioritas: P2.

### F3. Pertahankan sheet wallet dan kategori, samakan bahasanya

WalletSheet dan CategorySheet yang sudah berbasis bottom sheet dipertahankan sebagai pola baku. Field saldo read-only saat edit yang sekarang abu-abu sebaiknya menjadi baris info bukan terlihat seperti input rusak: label Saldo awal, nilai tabular, dan satu baris hint i18n di bawahnya. Teks hint yang sekarang sudah ada dipertahankan.

Prioritas: P2.

## G. Settings

### G1. Pengganti UserCard dan SyncCard placebo menjadi StatusRow jujur

Sekarang: kartu profil berisi avatar huruf L dan tombol Google yang hanya membuka alert, kini berlabel Coming soon di permukaan tombol. Cloud Sync memakai Switch disabled yang terlihat seperti toggle sungguhan.

Ganti dengan pengelompokan ulang tanpa kartu buang ruang:

1. Baris profil lokal satu baris mengikuti SettingRow G3: icon person netral, judul profil lokal, subtitle penyimpanan lokal. Tanpa avatar huruf dan tanpa tombol Google sampai autentikasi sungguhan ada.
2. Baris sinkronan menjadi baris status berisi judul Cloud Sync dan nilai teks bahwa sinkronan belum tersedia, dengan label versi rencana bila owner ingin menampilkannya. Switch disabled dihapus karena switch yang tidak bisa digeser melanggar aturan kontrol harus bekerja.
3. Export dan Import JSON serta Export CSV tetap sebagai aksi nyata dalam grup Data lokal dengan judul seksi yang jelas.

Bila owner ingin tetap memajang fitur masa depan, label Coming soon harus menjadi lencana teks kecil di baris status, bukan tombol yang terlihat primer.

Prioritas: P0 untuk kejujuran kontrol. Pengelompokan ulang P1.

### G2. Pengganti switch tema biner menjadi ThemeSegmented tiga opsi

Sekarang: `DESIGN.md:215` menjanjikan pilihan Light, Dark, System. UI hanya switch biner, dan toggle dari System mengubahnya menjadi pilihan eksplisit permanen sehingga System tidak bisa dipulihkan dari UI.

Ganti dengan kontrol tiga segmen Light, System, Dark berisi icon matahari, sistem, bulan beserta label. Terpilih ditandai tint dan bobot teks. Ini satu pola dengan A4.

Prioritas: P0 kesesuaian janji desain. Biaya kecil.

### G3. Pengganti baris setting tiga pola menjadi SettingRow

Sekarang: Manage Wallets dan Manage Categories adalah baris link dalam kartu Configuration. Preferences berisi baris switch plus baris chevron. Security berisi baris switchApp Lock plus baris Change PIN. Semuanya memakai icon kotak tint yang sama berulang.

Ganti dengan satu komponen `SettingRow`:

1. Icon kiri monochrome tanpa kotak tint, atau tile satu lapis sangat tipis bila perlu wadah sentuh visual. Satu keputusan untuk semua baris.
2. Judul dan subtitle opsional satu baris.
3. Trailing persis satu jenis per baris: switch saja untuk boolean, nilai teks plus chevron untuk navigasi atau picker, atau chip status untuk informasi. Tidak pernah switch di dalam baris yang bisa diketuk seluruhnya.
4. Pemisah hairline di dalam grup card mengikuti pola grup Settings yang sudah ada.
5. Semua Pressable baris minimal 48px tinggi dengan label akses judul baris.

Thumb switch saat ini juga perlu perbaikan warna: track aktif pada `components/ui/switch.tsx:22-25` memakai near-white saat dark sehingga terlihat seperti bulan sabit dan thumb tenggelam. Tanpa membongkar primitive, oper prop `trackColorOn` dengan token primary emerald dan thumb putih agar makna aktif terbaca universal. Primitive AniUI tidak diedit, cukup pemakaian prop yang sudah disediakan.

Prioritas: P1. Perbaikan warna switch P1 cepat.

### G4. Pengganti baris Delete All Records menjadi DangerSection

Sekarang: tidak ada judul seksi, teks bahaya tampil seperti baris biasa, dan dialog baru menjelaskan akibat setelah ketuk.

Ganti dengan seksi Danger zone berisi judul seksi, baris destruktif dengan icon sampah rose, subtitle dinamis berisi jumlah transaksi yang akan terhapus dan penjelasan wallet tetap ada, dan jarak atas yang lebih besar dari seksi lain. Dialog konfirmasi yang ada dipertahankan.

Prioritas: P0 konteks keamanan sebelum tindakan destruktif.

### G5. Pengganti pola PIN di sheet menjadi PinDotsInput

Dirinci di rekomendasi H karena dipakai bersama App Lock.

## H. App Lock dan PIN

### H1. Pengganti tiga metode input PIN menjadi PinDotsInput satu alur

Sekarang di `components/app-lock/app-lock-screen.tsx`: titik PIN bisa diketuk untuk fokus, field TextInput terlihat memuat PIN yang sama, numpad custom menjadi metode ketiga, dan tombol Unlock manual menjadi metode keempat. Di Settings, Set PIN dan Change PIN memakai keyboard sistem number-pad, pola berbeda lagi.

Ganti dengan komponen `PinDotsInput` dipakai di lock, set PIN, dan ganti PIN:

1. Titik PIN empat lingkaran adalah satu satunya indikator visual. Terisi emerald solid tanpa shadow glow.
2. Numpad custom hanya di App Lock. Submit otomatis tepat saat digit keempat masuk. Tombol Unlock manual dihapus pada alur numpad.
3. TextInput tetap ada tersembunyi untuk keyboard fisik dan assistive technology, tetapi tidak digambar sebagai field kedua yang bersaing dengan titik.
4. Di sheet Settings, field mengikuti pola yang sama: titik indikator, input sistem boleh tetap dipakai, tetapi judul dan urutan langkah diseragamkan menjadi Masukkan PIN, Konfirmasi PIN.
5. Pesan error, sisa percobaan, dan banner cooldown tetap live region dan teks, perilaku yang sekarang sudah baik dan dipertahankan persis.

Prioritas: P1 keamanan terasa dan kejelasan. Bukan P0 karena PIN yang sekarang tetap berfungsi.

### H2. Hapus gesture hapus PIN tersembunyi

Long press pada baris Change PIN untuk menghapus PIN kini sudah punya subtitle penjelas, itu perbaikan. Rekomendasi akhir tetap: hapus gesture long press sebagai satu satunya jalan pintas. Aksi Remove PIN yang terlihat di dalam sheet Change PIN sudah cukup dan juga terlihat. Satu aksi destruktif satu jalan yang terlihat.

Prioritas: P1.

## I. Onboarding

### I1. Pangkas lima step menjadi tiga step inti

Sekarang: Welcome, Wallets, Categories, Demo data, Summary. Kategori preset dan demo data adalah nilai yang bisa menyusul, bukan syarat transaksi pertama.

Ganti dengan alur inti tiga step:

1. Welcome berisi bahasa dan mata uang.
2. Wallets berisi wallet awal dan saldo.
3. Summary berisi ringkasan dan pilihan opsional data contoh sebagai satu toggle di layar yang sama.

Kategori bawaan terpasang otomatis tanpa layar khusus, dan bisa dikelola kapan saja dari Manage Categories yang sudah ada. Skip tetap ada di header dengan perilaku yang sama.

Risiko yang diakui: user yang memang ingin mengkurasi kategori sejak awal mendapat jalur lebih dalam lewat Settings. Itu tradeoff yang disengaja untuk time to first transaction yang cepat, pola onboarding progresif pada referensi finance app.

Prioritas: P1 pengalaman pertama. Perlu keputusan owner di daftar akhir laporan.

### I2. Samakan affordance terpilih di semua pilihan onboarding

Bahasa terpilih memakai checkmark circle, mata uang terpilih hanya tint. Samakan aturan A1 angka 4: terpilih selalu check ditambah tint, di semua pemilih termasuk wallet sheet, kategori onboarding, bahasa, dan mata uang settings.

Prioritas: P1 murah.

### I3. Ganti tombol edit dan hapus kecil bertumpuk menjadi aksi baris yang jelas

Sekarang baris wallet onboarding membungkus Pressable edit di dalam Pressable edit lain, plus tombol hapus icon 18px. Baris kategori terlihat bisa diketuk padahal tidak bisa diedit.

Ganti:

1. Baris wallet dan kategori memakai ListRow A1. Ketuk baris membuka editor.
2. Hapus memakai swipe ke kiri dengan konfirmasi urung berupa toast beberapa detik, atau menu overflow titik tiga berisi Edit dan Hapus berlabel teks. Rekomendasi laporan: swipe dengan undo untuk wallet dan kategori onboarding, ditambah tombol hapus tetap ada di dalam editor sebagai jalan yang terlihat.
3. Batas minimum satu wallet dan satu kategori per tipe tetap dipertahankan, dan bila batas tercapai tombol hapus dinonaktifkan dengan penjelasan akses, bukan hanya opacity.

Prioritas: P1.

### I4. Ganti modal tengah editor onboarding menjadi sheet bawah yang sama

WalletEditModal dan CategoryEditModal onboarding memakai modal tengah, sedangkan screen wallet dan kategori luar sudah memakai WalletSheet dan CategorySheet bottom sheet untuk tugas yang sama. Dua implementasi untuk pekerjaan yang sama menimbulkan drift visual.

Ganti: onboarding memakai ulang sheet yang sama, atau satu editor sheet bersama dengan mode awal yang menerima nilai awal. Modal tengah dihapus dari onboarding.

Prioritas: P1 pemeliharaan, P2 visual.

### I5. Ganti toggle demo dan icon lab menjadi SettingRow dengan icon domain

Kartu toggle demo memakai icon flask dan Pressable luar berisi Switch dalam, pola dua kontrol yang sama seperti G3. Ganti menjadi SettingRow G3 dengan switch tunggal. Icon memakai bagan contoh atau dokumen, bukan lab, karena metafora lab tidak berhubungan dengan data contoh keuangan. Banner peringatan saldo memakai token warning dari A5, bukan amber hardcode.

Prioritas: P2.

## J. Tab bar dan startup aplikasi

### J1. Pertahankan quick add tengah, beri label pemakaian pertama

Sekarang: tombol plus 56px emerald di tengah tab bar tanpa label, duduk di dalam bar dengan shadow. Penempatan cepat ini benar untuk aplikasi pencatat manual dan dipertahankan, menyimpang dari tab bar standar secara sadar karena aksi utama produk adalah menambah transaksi.

Perbaikan yang disarankan:

1. Tombol terangkat sedikit di atas garis bar dengan ring warna background setebal 3 sampai 4px agar terpisah jelas dari dua tab di sampingnya.
2. Pada pemakaian pertama sebelum transaksi pertama tersimpan, teks kecil Tambah di bawah plus. Label hilang permanen setelah transaksi pertama berhasil, disimpan di store.
3. Shadow hanya pada tombol melayang ini sebagai satu elemen terangkat yang disengaja, sesuai pengecualian elevation di `DESIGN.md:246`.

Referensi: Apple HIG tab bars dan Material navigation bar untuk struktur 4 destinasi plus satu aksi, Material FAB untuk tombol melayang berlabel. Pola ini meminjam struktur, bukan meniru identitas visual produk lain.

Prioritas: P2.

### J2. Pengganti layar startup mentah menjadi AppStartupState

Sekarang: index mengembalikan null saat hydrating, loading database memakai teks Inggris dan Text React Native, serta error migrasi tampil merah hardcode tanpa tombol pemulihan di `app/_layout.tsx`.

Ganti dengan komponen startup bersama:

1. Saat belum siap, permukaan brand yang sama dengan splash native, tanpa lompatan visual dari splash ke kosong.
2. Saat error, kartu berisi judul i18n, pesan singkat, tombol Coba lagi yang menjalankan ulang inisialisasi, dan teks versi aplikasi untuk laporan bug.
3. Tidak ada teks error mentah dan tidak ada warna hardcode di luar token.

Prioritas: P1 ketahanan, jarang terlihat tetapi jalan buntu saat terjadi.

## Kapan rekomendasi ini dianggap selesai

Setiap nomor yang disetujui perlu bukti berikut sebelum dinyatakan beres:

1. Screenshot device untuk screen terkait dari scrcpy virtual display, dibandingkan sebelum dan sesudah.
2. Semua kontrol yang diubah diketuk satu per satu dan perilakunya sesuai janji barisnya.
3. Teks baru lewat i18n en dan id. Kontras pasangan warna baru dicek dengan skrip kontras di skill antislop-human dan lolos AA untuk teks normal.
4. Target sentuh minimal 44px terkonfirmasi pada komponen baru.
5. `pnpm lint`, `pnpm lint:biome`, `pnpm format:check`, dan `pnpm exec tsc --noEmit` lolos untuk file yang diubah, mengikuti aturan repo.
6. Bila skema database berubah karena rekomendasi data, migrasi digenerate lewat `pnpm db:generate` pada commit yang sama. Sejauh ini tidak ada rekomendasi yang menuntut perubahan skema.

Urutan batch yang disarankan bila laporan ini disetujui sebagian atau penuh:

1. Batch P0 visual: C1 MonthNavigator anti overflow, E1 lipatan kategori, B2 mask chip wallet, G4 DangerSection, G1 kontrol jujur pada Sync dan Google, G2 tema tiga opsi.
2. Batch fondasi: A1 ListRow, A2 ScreenHeader, A3 EmptyState, A4 SegmentedControl, G3 SettingRow termasuk warna switch emerald.
3. Batch analitik: D1 DonutLegend, D3 BudgetProgress, D4 sumber bulan tunggal, D2 label tab sesuai keputusan owner.
4. Batch form: E2 CategoryPickerSheet, E3 wallet dan transfer swap, E4 MetaRow, E5 segmen tipe, E6 numpad datar, F1 F2 F3 daftar kelola.
5. Batch keamanan dan pertama kali: H1 H2 PinDotsInput, I1 sampai I5 onboarding, J1 FAB berlabel pertama, J2 startup state, A5 sapu bersih i18n dan token.

## Keputusan yang perlu dipilih owner

1. G2 dan D4: apakah tema tiga opsi Light System Dark dan sumber bulan tunggal dikerjakan pada batch awal.
2. D2: tambah grafik tren 6 bulan sungguhan, atau ganti label tab Trends menjadi Spending.
3. G1: hapus tombol Google dan switch Cloud Sync dari Settings sampai fitur nyata ada, atau pertahankan sebagai baris status berlabel Coming soon.
4. I1: pangkas onboarding menjadi tiga step inti dengan kategori otomatis, atau tetap lima step lengkap.
5. J1: label "Tambah" pada FAB hanya sampai transaksi pertama tersimpan, atau permanen di bawah plus.
6. A5: tambah token warning resmi di `global.css` dan `DESIGN.md`, atau semua peringatan memakai rose dengan label teks.
7. Penempatan komponen bersama lintas fitur untuk ListRow, MonthNavigator, EmptyState, dan SegmentedControl: folder `components/shared/` baru khusus komponen bersama yang dipakai lebih dari satu fitur, atau sebar mengikuti fitur pemilik utama. Aturan repo mengizinkan ekstraksi bila dipakai banyak file, laporan ini hanya meminta keputusan foldernya.

## Referensi

Semua tautan di bawah diverifikasi dengan fetch langsung pada 15 Desember 2026. Pencarian web pada sesi audit gagal karena kuota HTTP 402, jadi daftar ini bukan hasil ranking pencarian.

1. Apple Human Interface Guidelines, Tab Bars. https://developer.apple.com/design/human-interface-guidelines/tab-bars
   Dipakai untuk: struktur tab bar bawah, label wajib terbaca, batas jumlah destinasi. Berhubungan dengan rekomendasi J1.
2. Material Design 3, Navigation Bar. https://m3.material.io/components/navigation-bar/overview
   Dipakai untuk: destinasi utama selalu terlihat, status aktif dibaca dari icon dan label bukan warna saja. Berhubungan dengan J1 dan A4.
3. Material Design 3, Floating Action Button. https://m3.material.io/components/floating-action-button/overview
   Dipakai untuk: aksi utama melayang yang terpisah dari bar navigasi dan berlabel pada konteks yang ambigu. Berhubungan dengan J1.
4. Nielsen Norman Group, Mobile User Experience: Limitations and Strengths. https://www.nngroup.com/articles/mobile-ux/
   Dipakai untuk: target jempol, chrome konsisten, hindari gesture tersembunyi sebagai satu satunya jalan. Berhubungan dengan C1, H2, I3.
5. Copilot Money. https://copilot.money/
   Dipakai untuk pola data dan interaksi saja: net worth satu angka, budget per kategori dengan sisa terlihat, transaksi dikelompokkan, kategori sebagai identitas transaksi. Berhubungan dengan B1, D1, E2. Tampilan visual Copilot tidak disalin, sesuai aturan anti clone R-30.
6. Monarch Money. https://www.monarch.com/
   Dipakai untuk pola data saja: satu daftar transaksi bersih yang bisa dicari dan difilter, reports arus masuk dan keluar, dashboard yang bisa diringkas. Berhubungan dengan B1, C3, C4, D1.
7. YNAB. https://ynab.com/
   Dipakai untuk pola budget saja: uang diberi tugas per kategori dan sisa tugas selalu eksplisit. Berhubungan dengan D3.
8. Dokumen internal `DESIGN.md` baris 215 sampai 256 dan aturan repo di `AGENTS.md`.
   Dipakai sebagai arah utama: Obsidian and Emerald, dark sebagai mode signature dengan light dan system tetap didukung penuh, slider hairline, bottom sheet untuk picker, motion maksimal 400ms, semua copy lewat i18n, label akses berbahasa Inggris.

Catatan kejujuran referensi: halaman produk Copilot, Monarch, dan YNAB berubah seiring pemasaran produknya. Yang dipakai dari ketiganya adalah pola informasi yang terlihat pada halaman publik saat diverifikasi, yaitu ringkasan arus, budget per kategori, dan daftar transaksi. Tidak ada angka pengguna, klaim kepatuhan, atau testimoni dari referensi tersebut yang disalin ke aplikasi.
