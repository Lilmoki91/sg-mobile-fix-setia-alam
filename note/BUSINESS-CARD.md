# Kad Perniagaan / Business Card

## Bahasa Malaysia

- Menu admin **Kad Perniagaan**: pilih satu JPEG, PNG atau WebP (maksimum 5 MB), semak pratonton, isi teks alternatif BM dan English, kemudian **Muat naik & Simpan**.
- Muat naik menggantikan satu kad aktif. Kad asal kekal sebelum muat naik pertama. Teks dalam gambar tidak diterjemahkan secara automatik; gunakan reka bentuk dwibahasa jika perlu.
- Label, mesej status/ralat dan teks alternatif mengikut pilihan bahasa sedia ada. Menukar bahasa tidak memadam pilihan fail atau nilai borang.
- Laman pelanggan memeriksa API setiap 60 saat dan apabila kembali ke tab pelayar. KV eventually consistent: perubahan biasanya mengambil kira-kira 1–2 minit, mungkin lebih lama. Jika API gagal, gambar terakhir kekal.
- Kongsi dan muat turun menggunakan gambar yang dipaparkan, bukan URL kad lama. Perkongsian fail bergantung pada sokongan pelayar; pautan gambar digunakan sebagai alternatif.

## English

- Open **Business Card** in the admin menu. Select one JPEG, PNG or WebP (maximum 5 MB), review its preview, enter Malay and English alternative text, then **Upload & Save**.
- An upload replaces the single active card. The original remains until the first upload. Image contents are not automatically translated; upload a bilingual design if needed.
- Labels, status/error messages and alternative text follow the existing language switch. Switching languages preserves unsaved fields and the selected file.
- The customer page polls every 60 seconds and when returning to the browser tab. KV propagation typically takes approximately 1–2 minutes and can take longer. API failures preserve the last displayed image.
- Sharing and downloading use the displayed image with the correct file extension. Browsers without file-sharing support share the image link instead.

## Backend / Hosting

Requires Cloudflare Pages Functions, the existing admin authentication configuration, KV binding `GALLERY_KV`, and these existing Cloudinary settings:

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY` (secret)
- `CLOUDINARY_API_SECRET` (secret)
- `CLOUDINARY_GALLERY_PRESET` (signed preset; JPEG/PNG/WebP, up to 5242880 bytes; must not override public IDs)

No new package, Firebase collection or separate gallery password is required. Secrets remain server-side. Static HTML preview alone cannot perform the upload.

- `GET /api/business-card`: public card metadata, or `card: null`.
- `GET /api/business-card?admin=1`: same metadata, requires the existing admin session.
- `POST /api/business-card`: multipart `file`, `altMs`, `altEn`; requires admin session and same-origin request. Both alternative texts are required, up to 160 characters each. Server validates file size, MIME and signature.
- KV record: `settings:business-card`, separate from shop gallery records.
- Cloudinary IDs: `business-card/<uuid>`. Old uploads are intentionally retained to avoid broken images during KV propagation/concurrent reads. Review and remove unused older assets manually in Cloudinary after propagation; never delete the currently referenced asset. Failed/time-out operations may also leave orphan assets.
- Avoid simultaneous edits across admin devices: KV writes are not transactional. Apply suitable edge upload rate limits.

## Semakan / Checks

1. Upload a valid image; verify preview, save status, and the customer card after propagation.
2. Switch BM/English before and after saving; verify labels, messages, alt text, and preserved form values.
3. Check share/download uses the new image and correct extension.
4. Check invalid formats, empty files and files larger than 5 MB are rejected.
5. Check unauthenticated POST requests are rejected and failed uploads preserve the current card.
6. Check unavailable API/configuration shows an admin error without replacing the customer image.

Actual upload integration must be checked on the configured Cloudflare/Cloudinary deployment.
