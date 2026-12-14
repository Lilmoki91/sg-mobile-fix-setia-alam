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
      <label class="block"><span data-notice="message"></span><textarea name="message" maxlength="1000" rows="4" required placeholder="Tulis mesej notifikasi Bahasa Malaysia…" class="w-full border rounded-xl px-4 py-2"></textarea></label>
    </fieldset>
    <fieldset class="admin-notice-language" lang="en">
      <legend>English (EN)</legend>
      <label class="block"><span data-notice="titleEn"></span><input name="titleEn" maxlength="120" class="w-full border rounded-xl px-4 py-2"></label>
      <label class="block"><span data-notice="messageEn"></span><textarea name="messageEn" maxlength="1000" rows="4" placeholder="Write your English notification message…" class="w-full border rounded-xl px-4 py-2"></textarea></label>
    </fieldset>
    <p class="text-xs" data-notice="languageHelp"></p>
    <p role="status" aria-live="polite" data-notice="status"></p>
    <div class="flex gap-2"><button type="submit" class="bg-blue-600 text-white px-4 py-2 rounded-xl" data-notice="send"></button><button type="button" class="px-4 py-2 rounded-xl" data-notice="cancel"></button></div>
  </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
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
    el('heading').textContent = t('Notifikasi servis / telefon', 'Service / phone notification');
    el('lifetimeLabel').textContent = t('Tempoh Notifikasi', 'Notification Lifetime');
    el('temporary').textContent = t('Sementara — 7 hari', 'Temporary — 7 days');
    el('permanent').textContent = t('Kekal — sehingga admin padam', 'Permanent — until admin deletes');
    el('help').textContent = t('Pelanggan boleh membaca mesej melalui loceng notifikasi atau butang Baca mesej admin pada kad. Pilih 7 hari untuk tamat secara automatik, atau kekal tanpa tarikh tamat sehingga admin memadamnya di panel Notifikasi → Senarai Notifikasi → Padam.', 'Customers can read the message from the notification bell or the Read admin message button on the card. Choose 7 days for automatic expiry, or permanent with no expiry until an admin deletes it under Notifications → Notification List → Delete.');
    el('title').textContent = t('Tajuk (BM)', 'Title (BM)');
    el('message').textContent = t('Mesej (BM)', 'Message (BM)');
    el('titleEn').textContent = t('Tajuk (EN, pilihan)', 'Title (EN, optional)');
    el('messageEn').textContent = t('Mesej (EN, pilihan)', 'Message (EN, optional)');
    el('languageHelp').textContent = t('Isi kedua-dua bahasa untuk paparan dwibahasa. Jika English kosong, teks BM digunakan.', 'Fill in both languages for bilingual display. If English is empty, BM text is used.');
    if (noticeStatus) el('status').textContent = t(...noticeStatus) + statusDetail;
    el('send').textContent = t('Hantar Notifikasi', 'Send Notification');
    el('cancel').textContent = t('Batal', 'Cancel');
    el('close').setAttribute('aria-label', t('Tutup notifikasi', 'Close notification'));
    el('close').title = t('Tutup notifikasi', 'Close notification');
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
        setStatus('Notifikasi kekal berjaya dihantar. Padam secara manual di panel Notifikasi.', 'Permanent notification sent. Delete it manually in the Notifications panel.');
      } else {
        setStatus('Notifikasi 7 hari berjaya dihantar.', '7-day notification sent.');
      }
    } catch (error) {
      setStatus('Gagal menghantar: ', 'Unable to send: ', error.message);
    } finally { busy = false; form.elements.lifetime.disabled = false; imagePicker.setDisabled(false); el('send').disabled = false; el('cancel').disabled = false; el('close').disabled = false; }
  });
  window.StoreNotificationAdmin = {
    open(type, id, title, message, titleEn = '', messageEn = '') {
      if (busy || !id || !['service', 'stock'].includes(type)) return;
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
    label: () => t('Notifikasi (7 hari / kekal)', 'Notification (7 days / permanent)')
  };
  document.addEventListener('admin-language', translate);
})();
