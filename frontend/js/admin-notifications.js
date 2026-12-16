// Composer bersama untuk notifikasi kad servis dan produk yang sudah disimpan.
(function () {
  'use strict';
  const t = (ms, en) => document.documentElement.lang === 'en' ? en : ms;
  let target = null, busy = false;
  const dialog = document.createElement('dialog');
  dialog.className = 'phone-dialog admin-notice-dialog';
  dialog.setAttribute('aria-labelledby', 'admin-notice-heading');
  dialog.innerHTML = `<header class="admin-notice-header">
    <h2 id="admin-notice-heading" data-notice="heading"></h2>
    <button type="button" class="admin-notice-close" data-notice="close" autofocus><svg aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
  </header>
  <form class="admin-notice-form space-y-4 p-5">
    <label class="block">
      <span data-notice="lifetimeLabel"></span>
      <select name="lifetime" required aria-describedby="admin-notice-help" class="w-full border rounded-xl px-4 py-2">
        <option value="temporary" data-notice="temporary"></option>
        <option value="permanent" data-notice="permanent"></option>
      </select>
    </label>
    <p id="admin-notice-help" class="text-sm" data-notice="help"></p>
    <fieldset class="admin-notice-language" lang="ms">
      <legend>Bahasa Malaysia (BM)</legend>
      <label class="block"><span data-notice="title"></span><input name="title" maxlength="120" required class="w-full border rounded-xl px-4 py-2"></label>
      <label class="block"><span data-notice="message"></span><textarea name="message" maxlength="1000" rows="4" required placeholder="Tulis caption promosi Bahasa Malaysia…" class="w-full border rounded-xl px-4 py-2"></textarea></label>
    </fieldset>
    <fieldset class="admin-notice-language" lang="en">
      <legend>English (EN)</legend>
      <label class="block"><span data-notice="titleEn"></span><input name="titleEn" maxlength="120" class="w-full border rounded-xl px-4 py-2"></label>
      <label class="block"><span data-notice="messageEn"></span><textarea name="messageEn" maxlength="1000" rows="4" placeholder="Write your English promotion caption…" class="w-full border rounded-xl px-4 py-2"></textarea></label>
    </fieldset>
    <p class="text-xs" data-notice="languageHelp"></p>
    <p role="status" aria-live="polite" data-notice="status"></p>
    <div class="flex gap-2"><button type="submit" class="bg-blue-600 text-white px-4 py-2 rounded-xl" data-notice="send"></button><button type="button" class="px-4 py-2 rounded-xl" data-notice="cancel"></button></div>
  </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  window.AdminContentAI.mount(form, {
    titleMs: form.elements.title, messageMs: form.elements.message,
    titleEn: form.elements.titleEn, messageEn: form.elements.messageEn
  }, () => ({ type: target?.type, target: target?.id, displayLifetime: form.elements.lifetime.value }));
  const el = name => dialog.querySelector(`[data-notice="${name}"]`);
  const imageHost = document.createElement('div');
  el('status').before(imageHost);
  const imagePicker = window.NotificationImageAdmin.mount(imageHost);
  let noticeStatus = null, statusDetail = '';
  function setStatus(ms, en, detail = '') {
    noticeStatus = [ms, en]; statusDetail = detail;
    el('status').textContent = t(ms, en) + detail;
  }
  function translate() {
    el('heading').textContent = t('Promosi servis / telefon', 'Service / phone promotion');
    el('lifetimeLabel').textContent = t('Tempoh Promosi', 'Promotion Duration');
    el('temporary').textContent = t('Sementara — 7 hari', 'Temporary — 7 days');
    el('permanent').textContent = t('Kekal — sehingga admin padam', 'Permanent — until admin deletes');
    el('help').textContent = t('Kad dipaparkan di bahagian Promosi pada laman utama, bukan loceng. Tambah gambar dan caption ringkas; CTA membuka servis atau telefon ini. Pilih 7 hari atau kekal. Padam promosi yang tidak lagi tersedia melalui panel Promosi & Pengumuman.', 'The card appears in homepage Promotions, not the bell. Add an image and short caption; the CTA opens this service or phone. Choose 7 days or permanent. Delete unavailable offers in Promotions & Announcements.');
    el('title').textContent = t('Tajuk (BM)', 'Title (BM)');
    el('message').textContent = t('Caption (BM)', 'Caption (BM)');
    el('titleEn').textContent = t('Tajuk (EN, pilihan)', 'Title (EN, optional)');
    el('messageEn').textContent = t('Caption (EN, pilihan)', 'Caption (EN, optional)');
    el('languageHelp').textContent = t('Isi kedua-dua bahasa untuk paparan dwibahasa. Jika English kosong, teks BM digunakan.', 'Fill in both languages for bilingual display. If English is empty, BM text is used.');
    if (noticeStatus) el('status').textContent = t(...noticeStatus) + statusDetail;
    el('send').textContent = t('Terbitkan Promosi', 'Publish Promotion');
    el('cancel').textContent = t('Batal', 'Cancel');
    el('close').setAttribute('aria-label', t('Tutup promosi', 'Close promotion'));
    el('close').title = t('Tutup promosi', 'Close promotion');
  }
  const closeDialog = () => { if (!busy) dialog.close(); };
  el('cancel').addEventListener('click', closeDialog);
  el('close').addEventListener('click', closeDialog);
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    document.body.classList.remove('admin-notice-open');
    imagePicker.reset();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !target) return;
    const lifetime = form.elements.lifetime.value;
    if (!['temporary', 'permanent'].includes(lifetime)) {
      setStatus('Tempoh tidak sah.', 'Invalid lifetime.');
      return;
    }
    const title = form.elements.title.value.trim(), message = form.elements.message.value.trim();
    const titleEn = form.elements.titleEn.value.trim(), messageEn = form.elements.messageEn.value.trim();
    if (!title || !message || title.length > 120 || message.length > 1000 || titleEn.length > 120 || messageEn.length > 1000) return;
    busy = true;
    form.elements.lifetime.disabled = true;
    imagePicker.setDisabled(true);
    el('send').disabled = true; el('cancel').disabled = true; el('close').disabled = true;
    setStatus('Menghantar…', 'Sending…');
    try {
      if (window.sgmAuth?.current?.role !== 'admin') throw new Error(t('Sila log masuk sebagai admin.', 'Please sign in as an admin.'));
      const { collection, addDoc, serverTimestamp, Timestamp } = await window.ensureFirestoreFns();
      const imageData = await imagePicker.value();
      const link = new URL('index.html', document.baseURI);
      link.searchParams.set('notificationType', target.type);
      link.searchParams.set('notificationTarget', target.id);
      link.hash = target.type === 'service' ? 'services-tab' : 'phones-tab';
      await addDoc(collection(window.db, 'store_notifications'), {
        ...imageData,
        type: target.type, lifetime, title, message,
        titleMs: title, messageMs: message, titleEn, messageEn,
        link: link.pathname + link.search + link.hash,
        createdAt: serverTimestamp(),
        expiresAt: lifetime === 'permanent' ? null : Timestamp.fromDate(new Date(Date.now() + 7 * 86400000)), isActive: true
      });
      imagePicker.reset();
      if (lifetime === 'permanent') {
        setStatus('Promosi kekal diterbitkan di laman utama. Padam melalui panel Promosi & Pengumuman.', 'Permanent promotion published on the homepage. Delete it in Promotions & Announcements.');
      } else {
        setStatus('Promosi diterbitkan di laman utama selama 7 hari.', 'Promotion published on the homepage for 7 days.');
      }
    } catch (error) {
      setStatus('Gagal menghantar: ', 'Unable to send: ', error.message);
    } finally { busy = false; form.elements.lifetime.disabled = false; imagePicker.setDisabled(false); el('send').disabled = false; el('cancel').disabled = false; el('close').disabled = false; }
  });
  window.StoreNotificationAdmin = {
    open(type, id, title, message, titleEn = '', messageEn = '') {
      if (busy || !id || !['service', 'stock'].includes(type)) return;
      window.AdminContentAI.invalidate(form);
      target = { type, id: String(id) }; noticeStatus = null; statusDetail = '';
      form.elements.lifetime.value = 'temporary';
      translate();
      imagePicker.reset();
      form.elements.title.value = String(title || '').slice(0, 120);
      form.elements.message.value = String(message || '').slice(0, 1000);
      form.elements.titleEn.value = String(titleEn || '').slice(0, 120);
      form.elements.messageEn.value = String(messageEn || '').slice(0, 1000);
      el('status').textContent = '';
      if (!dialog.open) dialog.showModal();
      document.body.classList.add('admin-notice-open');
      form.scrollTop = 0;
      el('close').focus({ preventScroll: true });
    },
    label: () => t('Promosi (7 hari / kekal)', 'Promotion (7 days / permanent)')
  };
  document.addEventListener('admin-language', translate);
})();
