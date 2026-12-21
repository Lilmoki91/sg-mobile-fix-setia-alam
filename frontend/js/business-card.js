(() => {
  'use strict';
  const image = document.getElementById('business-card-img');
  const form = document.getElementById('business-card-form');
  if (!image && !form) return;
  const texts = {
    menu: ['Kad Perniagaan', 'Business Card'],
    heading: ['Pengurusan Kad Perniagaan', 'Business Card Management'],
    help: ['Muat naik satu gambar untuk menggantikan kad perniagaan di laman pelanggan. JPEG, PNG atau WebP, maksimum 5 MB.', 'Upload one image to replace the business card on the customer page. JPEG, PNG or WebP, maximum 5 MB.'],
    languageHelp: ['Teks alternatif menyokong BM dan English; tulisan dalam gambar tidak diterjemahkan secara automatik.', 'Alternative text supports Malay and English; text inside the image is not translated automatically.'],
    altMs: ['Teks alternatif (BM)', 'Alternative text (Malay)'],
    altEn: ['Teks alternatif (English)', 'Alternative text (English)'],
    file: ['Pilih gambar kad baharu', 'Choose a new card image'],
    preview: ['Pratonton kad perniagaan', 'Business card preview'],
    save: ['Muat naik & Simpan', 'Upload & Save'],
    cancel: ['Batal pilihan', 'Cancel selection'],
    refresh: ['Muat semula', 'Refresh'],
    loading: ['Memuatkan kad perniagaan…', 'Loading business card…'],
    saving: ['Memuat naik kad perniagaan…', 'Uploading business card…'],
    saved: ['Kad berjaya disimpan. Paparan pelanggan dikemas kini dalam kira-kira 1–2 minit.', 'Card saved. The customer view will update in approximately 1–2 minutes.'],
    loaded: ['Kad semasa dimuatkan.', 'Current card loaded.'],
    original: ['Belum ada muat naik. Kad asal masih digunakan.', 'No upload yet. The original card is still in use.'],
    invalidImage: ['Pilih JPEG, PNG atau WebP yang sah, maksimum 5 MB.', 'Choose a valid JPEG, PNG or WebP image, maximum 5 MB.'],
    invalidText: ['Isi teks alternatif BM dan English, maksimum 160 aksara setiap satu.', 'Enter Malay and English alternative text, up to 160 characters each.'],
    session: ['Sesi admin tamat. Sila login semula.', 'Your admin session has expired. Please log in again.'],
    configuration: ['Konfigurasi GALLERY_KV atau Cloudinary belum lengkap pada Cloudflare.', 'GALLERY_KV or Cloudinary configuration is incomplete on Cloudflare.'],
    forbidden: ['Permintaan tidak dibenarkan.', 'Request not allowed.'],
    method: ['Kaedah permintaan tidak dibenarkan.', 'Request method not allowed.'],
    backend: ['Gagal menyimpan kad. Semak konfigurasi dan log Cloudflare/Cloudinary, kemudian cuba lagi.', 'Could not save the card. Check Cloudflare/Cloudinary configuration and logs, then retry.'],
    network: ['Tidak dapat menghubungi API. Semak sambungan dan pastikan Pages Functions tersedia.', 'Cannot reach the API. Check your connection and ensure Pages Functions are available.'],
    discard: ['Buang pilihan gambar dan perubahan yang belum disimpan?', 'Discard the selected image and unsaved changes?'],
    imageError: ['Gambar tidak dapat dipaparkan. Cuba muat semula.', 'The image could not be displayed. Try refreshing.']
  };
  const t = key => (texts[key] || texts.network)[document.documentElement.lang === 'en' ? 1 : 0];
  const defaults = { altMs: 'Kad perniagaan SG Mobile Fix Setia Alam', altEn: 'SG Mobile Fix Setia Alam business card' };
  const preview = document.getElementById('business-card-preview');
  const message = document.getElementById('business-card-message');
  const fileInput = document.getElementById('business-card-file');
  const ms = document.getElementById('business-card-alt-ms');
  const en = document.getElementById('business-card-alt-en');
  const fallback = image?.src || preview?.src;
  let card = null, busy = false, loading = false, dirty = false, previewUrl = null, statusKey = '';

  function translate() {
    document.querySelectorAll('[data-card-text]').forEach(node => { node.textContent = t(node.dataset.cardText); });
    if (message) message.textContent = statusKey ? t(statusKey) : '';
    const current = card || defaults;
    if (image) image.alt = document.documentElement.lang === 'en' ? current.altEn : current.altMs;
    if (preview) preview.alt = t('preview');
  }
  function status(key, error = false) {
    statusKey = key;
    if (message) {
      message.textContent = key ? t(key) : '';
      message.style.color = error ? '#dc2626' : '';
    }
  }
  function setBusy(value) {
    busy = value;
    form?.setAttribute('aria-busy', String(value));
    form?.querySelectorAll('input, button').forEach(node => { node.disabled = value; });
  }
  async function api(options = {}) {
    let response, data;
    try {
      response = await fetch(`/api/business-card${form ? '?admin=1' : ''}`, {
        credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(45000), ...options
      });
      data = await response.json();
    } catch { throw new Error('network'); }
    if (!response.ok) throw new Error(texts[data.code] ? data.code : 'network');
    if (!Object.prototype.hasOwnProperty.call(data, 'card')) throw new Error('network');
    if (data.card) {
      try {
        const url = new URL(data.card.url);
        if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' ||
            typeof data.card.altMs !== 'string' || typeof data.card.altEn !== 'string') throw new Error();
      } catch { throw new Error('network'); }
    }
    return data.card;
  }
  function clearPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  function resetForm() {
    clearPreview();
    form.reset();
    ms.value = card?.altMs || defaults.altMs;
    en.value = card?.altEn || defaults.altEn;
    preview.src = card?.url || fallback;
    dirty = false;
  }
  function render() {
    if (image) {
      const next = card?.url || fallback;
      if (image.src !== next) image.src = next;
    }
    translate();
  }
  async function refresh() {
    if (busy || loading || (form && dirty) || document.hidden) return;
    loading = true;
    if (form) { setBusy(true); status('loading'); }
    try {
      card = await api();
      render();
      if (form) { resetForm(); status(card ? 'loaded' : 'original'); }
    } catch (error) {
      if (form) status(error.message, true);
      // Preserve the last displayed card when the API is unavailable.
    } finally {
      loading = false;
      if (form) setBusy(false);
    }
  }
  if (form) {
    window.refreshAdminBusinessCard = refresh;
    form.addEventListener('input', () => { dirty = true; });
    fileInput.addEventListener('change', () => {
      clearPreview();
      preview.src = card?.url || fallback;
      const file = fileInput.files[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
        fileInput.value = ''; status('invalidImage', true); return;
      }
      previewUrl = URL.createObjectURL(file);
      preview.src = previewUrl;
      status('');
    });
    preview.addEventListener('error', () => status('imageError', true));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      if (!fileInput.files[0]) { status('invalidImage', true); return; }
      if (!ms.value.trim() || !en.value.trim()) { status('invalidText', true); return; }
      const body = new FormData();
      body.append('file', fileInput.files[0]);
      body.append('altMs', ms.value.trim());
      body.append('altEn', en.value.trim());
      setBusy(true); status('saving');
      try {
        card = await api({ method: 'POST', body });
        resetForm(); render(); status('saved');
      } catch (error) { status(error.message, true); }
      finally { setBusy(false); }
    });
    document.getElementById('business-card-cancel').addEventListener('click', () => { resetForm(); status(''); });
    document.getElementById('business-card-refresh').addEventListener('click', () => {
      if (dirty && !confirm(t('discard'))) return;
      resetForm(); refresh();
    });
    document.addEventListener('sgm-auth-changed', event => {
      if (!event.detail) { resetForm(); status('session', true); }
    });
    resetForm();
  } else {
    refresh();
    setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
  }
  new MutationObserver(translate).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  translate();
})();
