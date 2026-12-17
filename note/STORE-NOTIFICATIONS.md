# Promosi & Pengumuman

## Pembahagian paparan semasa
- `service` dan `stock` dipaparkan sebagai kad **Promosi / Promotions** di laman utama, antara badge waktu operasi dan Gambar Kedai. `announcement` sahaja dipaparkan pada loceng dan senarai **Pengumuman / Announcements**.
- Menggunakan satu snapshot `store_notifications`, tanpa migrasi atau salinan data. Rekod servis/telefon lama yang masih aktif terus menjadi promosi. Bacaan promosi tidak mengubah status dibaca atau dot loceng.
- Modul `promotions.js` dan `css/promotions.css` menyediakan gambar tanpa potongan, tajuk, caption penuh, CTA kapsul, leretan manual, titik penunjuk, kekunci anak panah serta tema cerah/gelap. Satu kad pada telefon; dua/tiga pada skrin besar. Tiada autoplay.
- Tajuk, caption dan CTA mengikut bahasa halaman; English kosong menggunakan BM. Banner yang mengandungi tulisan tidak diterjemah automatik. Tanpa gambar atau jika gambar gagal, ikon kategori menjadi gantian.
- Promosi tamat tempoh/tidak aktif disembunyikan. Bahagian disembunyikan jika tiada promosi atau bacaan data gagal. Padam promosi secara manual apabila telefon terjual atau servis tidak lagi tersedia; perubahan stok produk tidak memadam promosi secara automatik.
- Admin: **Promosi & Pengumuman** → pilih kategori → isi BM/EN dan gambar → **Terbitkan**. Bagi CTA ke item tertentu, gunakan butang **Promosi (7 hari / kekal)** pada kad servis/telefon. Edit/padam melalui senarai pengurusan yang sama; label setiap rekod menunjukkan destinasi paparan.
- Butang pelanggan “Baca mesej admin” pada kad katalog tidak lagi dijana. Pautan lama `?id=ID#notifications-tab` bagi promosi aktif dibawa ke kad Promosi di laman utama, bukan butiran pengumuman.
- Tempahan peribadi tidak diubah. Penyimpanan status bacaan per akaun memerlukan rules `notification_reads` terkini.
- Semakan manual: cipta promosi servis, promosi telefon dan pengumuman; pastikan hanya pengumuman menyalakan loceng. Semak CTA sasaran, BM/EN, tema, leretan/dot pada telefon dan desktop, gambar gagal, edit/padam langsung, tamat tempoh dan keadaan kosong. Pratonton statik tanpa Firebase/API tidak boleh membuktikan aliran data sebenar.

> Bahagian lama di bawah menerangkan penyimpanan, TTL dan muat naik; rujukan kepada semua kategori dalam loceng atau butang Baca mesej admin telah digantikan oleh pembahagian di atas.

## Dua tempoh
- `lifetime: "permanent"`, `expiresAt: null`: kekal sehingga admin memadam.
- `lifetime: "temporary"`, `expiresAt: Timestamp`: sementara selama 7 hari. Notifikasi lama tanpa `lifetime` masih menggunakan tarikh `expiresAt` sedia ada.
- `type` kekal sebagai kategori `announcement`, `service` atau `stock`.
- Panel admin menyediakan senarai, butang padam dan pembersihan rekod tamat tempoh ketika panel dibuka serta setiap minit selagi panel itu aktif.

## Auto-padam tanpa pelayar dibuka (wajib konfigurasi server)
Dalam Google Cloud Console untuk projek Firebase ini, buka **Firestore → Time-to-live (TTL)** dan cipta polisi:
- Collection group: `store_notifications`
- Timestamp field: `expiresAt`

Aktifkan polisi TTL. Semak keperluan billing dan caj pemadaman Firestore. TTL berjalan pada server tanpa Cloud Functions atau sesi admin. Pemadaman bukan serta-merta pada saat tamat; lazimnya berlaku dalam 24 jam selepas tamat tempoh. Frontend menyembunyikan notifikasi tepat selepas tarikh tamat, walaupun TTL belum memadam dokumen.

`expiresAt: null` dikecualikan daripada TTL, jadi notifikasi kekal tidak dipadam automatik. Tanpa polisi TTL, pemadaman fizikal hanya berlaku apabila panel notifikasi admin aktif. Kod pelayar sahaja tidak boleh menjamin pemadaman ketika tiada sesi terbuka.

## Paparan pelanggan
- `notifikasi.html` ialah fragmen HTML, seperti `phones.html` dan `profile.html`, bukan halaman kendiri.
- `index.html` hanya menyediakan bekas `#notifications-tab`. Modul `notifications.js` memuatkan fragmen melalui `fetch`, dengan butang cuba lagi jika pemuatan gagal.
- Loceng membuka tab notifikasi dalam `index.html` tanpa berpindah halaman atau memuat semula laman. Dot belum dibaca dan notifikasi pada kad menggunakan modul yang sama.
- Login, tema dan bahasa menggunakan keadaan halaman utama sedia ada.
- Semua kategori membuka mesej penuh. Butang **← Kembali ke senarai notifikasi** memulihkan senarai dan kedudukan skrol; pautan halaman utama membuka tab Home.
- Butang kapsul kekal di bawah skrin dan membuka tab servis/telefon sasaran tanpa meninggalkan halaman utama.
- Butang mesej pada kad membuka mesej dalam tab notifikasi. Pautan terus menggunakan `index.html?id=ID#notifications-tab`; bukan URL fragmen `notifikasi.html`.
- Notifikasi ditandakan dibaca apabila mesej aktif dibuka; ID yang tiada atau tamat tempoh kembali kepada senarai.

## Bacaan
Membuka loceng tidak menandakan semua pengumuman dibaca. Klik setiap item, atau tekan **Tandakan semua telah dibaca**. Status disimpan dalam koleksi Firestore `notification_reads`, dengan `ownerUid`, `notificationId`, `createdAtMs` dan `readAt`. Snapshot mengikut UID menyelaraskan status antara peranti/tab. Logout masih membersihkan storan pelayar untuk keselamatan, tetapi tidak memadam status bacaan di Firebase. Akaun lain mempunyai status berasingan. Pemadaman akaun turut memadam rekod bacaannya.

**Penting:** terbitkan kandungan `firebase/firestore.rules` terkini melalui Firebase Console → Firestore Database → Rules. Pelanggan hanya boleh membaca/menulis rekod bacaan sendiri dengan sesi sah. Tanpa rules baharu, UI memaparkan kegagalan status bacaan, bukan menganggap simpanan berjaya. Tunggu mesej “Menyimpan status bacaan…” selesai sebelum logout.

Rekod lama `sgm_read_notifications` tidak dipindahkan secara automatik kerana ia tidak mengenal pasti pemilik akaun. Selepas kemas kini ini, tandakan pengumuman lama sebagai dibaca sekali lagi. Dot disembunyikan sementara status akaun dimuatkan dan hanya muncul apabila terdapat pengumuman aktif yang belum dibaca. Pautan `/phones` membuka katalog dalam `index.html#phones-tab`.

Semakan manual: baca pengumuman → tunggu simpanan selesai → logout/login pelanggan; ulang dengan logout admin pada domain sama; pastikan dot tidak kembali. Akaun berlainan tidak mewarisi status. Terbitkan pengumuman baharu dan pastikan dot muncul. Semak juga kegagalan rangkaian, rules menolak akses, dan penyelarasan dua peranti.

## Notifikasi daripada kad servis dan telefon
- Dalam panel **Servis**, simpan servis aktif terlebih dahulu, kemudian klik **Notifikasi (7 hari / kekal)** pada kadnya.
- Dalam panel **Telefon Dijual**, simpan dan terbitkan produk terlebih dahulu, kemudian klik **Notifikasi (7 hari / kekal)** pada kadnya. Draf tidak boleh dihantar.
- Dialog membolehkan admin memilih **Sementara — 7 hari** (lalai) atau **Kekal — sehingga admin padam**, serta menyunting tajuk dan mesej tanpa mengubah data servis/produk. Penghantaran notifikasi berasingan daripada penyimpanan produk.
- Pilihan kekal menyimpan `lifetime: "permanent"` dan `expiresAt: null`, tanpa pemadaman TTL atau pembersihan tamat tempoh. Untuk memadam, buka **Notifikasi → Senarai Notifikasi → Padam** dan sahkan. Memadam notifikasi tidak memadam servis/produk.
- Label tempoh, bantuan dan status penghantaran menyokong BM/EN. Pertukaran bahasa mengekalkan pilihan tempoh dan draf mesej.
- Semakan manual: hantar notifikasi kekal bagi servis dan telefon, muat semula halaman, semak mesej pelanggan dalam BM/EN, kemudian padam melalui panel Notifikasi. Semak juga pilihan 7 hari masih mempunyai tarikh tamat.
- Pautan dijana automatik ke `index.html?notificationType=service&notificationTarget=ID#services-tab` atau `index.html?notificationType=stock&notificationTarget=ID#phones-tab`.
- Klik pelanggan membuka tab dan menyorot kad servis, atau membuka dialog butiran telefon selepas katalog dimuatkan. Jika kad telah disembunyikan/dipadam, menu masih dibuka tetapi kad tidak dipaparkan.
- Tempoh 7 hari menggunakan `expiresAt`; rekod fizikal dipadam oleh TTL atau pembersihan panel admin seperti diterangkan di atas. Data servis/produk tidak dipadam.

## Dwibahasa BM / English
- Borang notifikasi umum (kekal / sementara) dan dialog notifikasi kad menyediakan tajuk serta mesej BM dan EN. BM wajib; EN pilihan.
- Data disimpan dalam `titleMs`, `messageMs`, `titleEn`, `messageEn`. `title` dan `message` dikekalkan untuk keserasian.
- Pelanggan dan senarai admin memilih teks mengikut bahasa halaman. Jika terjemahan tiada, teks BM / rekod lama digunakan; tiada terjemahan automatik.
- Dialog servis mengisi teks daripada data BM/EN servis. Dialog telefon menggunakan nama produk yang sama bagi kedua-dua bahasa dan penerangan BM/EN jika tersedia. Admin boleh menyunting sebelum menghantar.
- Menukar bahasa tidak mengubah status bacaan atau mengosongkan medan borang. Notifikasi lama terus disokong tetapi tidak diterjemah secara automatik.

## Gambar notifikasi
- Semua kategori (`stock`, `service`, `announcement`) dan kedua-dua tempoh menyokong satu gambar pilihan, termasuk dialog **Notifikasi (7 hari / kekal)** pada kad.
- Pilih gambar dalam borang admin, semak pratonton, kemudian hantar. Untuk notifikasi lama: **Edit → Pilih / tukar gambar → Simpan perubahan**. **Buang gambar** hanya berkuat kuasa selepas simpan; **Batal** mengekalkan rekod asal.
- Format JPG/JPEG, PNG atau WebP, maksimum 5 MB. Penerangan gambar pilihan (maksimum 200 aksara) digunakan oleh pembaca skrin; gambar yang sama digunakan untuk BM/EN.
- `imageUrl` (URL HTTPS Cloudinary atau null) dan `imageAlt` disimpan dalam Firestore, bukan fail/Base64. Notifikasi lama tanpa medan gambar kekal disokong.
- Mesej penuh memaparkan gambar di atas tajuk/teks, selebar kad dengan nisbah asal tanpa potongan. Gambar gagal dimuat disembunyikan; teks masih boleh dibaca. Senarai loceng kekal ringkas.
- `POST /api/notification-images` memerlukan cookie admin aktif, origin sama dan fail multipart. Backend menyemak saiz serta tandatangan fail sebelum muat naik bertandatangan ke Cloudinary.
- Menggunakan konfigurasi galeri sedia ada: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_GALLERY_PRESET`. Preset mesti membenarkan `public_id` berawalan `store-notifications/` tanpa menukarnya. Tiada aset ini dimasukkan ke senarai galeri atau memerlukan `GALLERY_KV`.
- Cloudflare Pages Functions dan konfigurasi auth/Cloudinary mesti tersedia pada laman sebenar; pratonton statik tidak menyediakan API muat naik. Rahsia Cloudinary kekal di backend.
- Muat naik hanya berlaku ketika hantar/simpan. Jika Firestore gagal selepas muat naik, cuba simpan semula: URL muat naik digunakan semula selagi gambar/draf tidak ditukar.
- **Penyimpanan aset:** buang/tukar gambar, padam notifikasi dan TTL hanya membuang rujukan/rekod Firestore, bukan aset Cloudinary. Aset lama atau muat naik yang tidak sempat disimpan perlu dibersihkan secara manual dalam Cloudinary selepas memastikan URL tidak digunakan oleh notifikasi lain. Gambar awam tidak sesuai untuk kandungan sulit.
- Ujian manual: cipta setiap kategori dengan/tanpa gambar; semak kedua-dua tempoh dan BM/EN; tambah/tukar/buang gambar pada notifikasi lama; batal edit; cuba fail melebihi 5 MB/format salah, kegagalan API dan sesi tamat; pastikan tarikh tamat, pautan serta status bacaan tidak diubah oleh edit.

## Keselamatan
Rules sedia ada membenarkan bacaan awam dan penulisan/pemadaman hanya melalui `admin()`. Jangan masukkan data peribadi pelanggan.
