// Shared optional banner picker for the main composer, card composer and editor.
(function () {
  'use strict';
  const t = (ms, en) => document.documentElement.lang === 'en' ? en : ms;
  const pickers = new Set();
  function safeUrl(value) {
    if (typeof value !== 'string' || value.length > 2000) return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com'
        && !url.username && !url.password && !url.port ? url.href : '';
    } catch { return ''; }
  }
  function preview(item) {
    const url = safeUrl(item.imageUrl);
    if (!url) return null;
    const image = document.createElement('img');
    image.className = 'notice-image-preview';
    image.src = url;
    image.alt = item.imageAlt || '';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { image.hidden = true; });
    return image;
  }
  function mount(host, initial = {}) {
    const box = document.createElement('fieldset');
    box.className = 'notice-image-picker';
    const legend = document.createElement('legend');
    const help = document.createElement('p');
    const label = document.createElement('label');
    const caption = document.createElement('span');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    label.append(caption, input);
    const image = document.createElement('img');
    image.className = 'notice-image-preview';
    image.alt = '';
    image.hidden = true;
    image.referrerPolicy = 'no-referrer';
    const altLabel = document.createElement('label');
    const altCaption = document.createElement('span');
    const alt = document.createElement('input');
    alt.type = 'text';
    alt.maxLength = 200;
    altLabel.append(altCaption, alt);
    const remove = document.createElement('button');
    remove.type = 'button';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    box.append(legend, help, label, image, altLabel, remove, status);
    host.append(box);
    let currentUrl = '', file = null, blobUrl = '', uploadedUrl = '', invalid = false;
    function release() {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = '';
    }
    function translate() {
      legend.textContent = t('Gambar promosi / pengumuman (pilihan)', 'Promotion / announcement image (optional)');
      help.textContent = t('Satu gambar di atas teks. JPG, PNG atau WebP, maksimum 5 MB.', 'One image above the text. JPG, PNG or WebP, maximum 5 MB.');
      caption.textContent = t('Pilih / tukar gambar', 'Choose / replace image');
      altCaption.textContent = t('Penerangan gambar (pilihan, untuk pembaca skrin)', 'Image description (optional, for screen readers)');
      remove.textContent = t('Buang gambar', 'Remove image');
      if (invalid) {
        status.textContent = t('Pilih JPG, PNG atau WebP yang tidak kosong, maksimum 5 MB.', 'Choose a non-empty JPG, PNG or WebP, maximum 5 MB.');
        input.setCustomValidity(status.textContent);
      }
    }
    function show(url) {
      image.hidden = !url;
      if (url) image.src = url;
      else image.removeAttribute('src');
      remove.hidden = !url && !invalid;
      altLabel.hidden = !url;
    }
    function reset(value = {}) {
      release();
      currentUrl = safeUrl(value.imageUrl);
      file = null; uploadedUrl = ''; invalid = false;
      input.value = ''; input.setCustomValidity(''); status.textContent = '';
      alt.value = String(value.imageAlt || '').slice(0, 200);
      show(currentUrl);
    }
    input.addEventListener('change', () => {
      const selected = input.files[0];
      if (!selected) return;
      invalid = !['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)
        || !selected.size || selected.size > 5 * 1024 * 1024;
      if (invalid) { translate(); remove.hidden = false; return; }
      release();
      input.setCustomValidity(''); status.textContent = '';
      file = selected; uploadedUrl = '';
      blobUrl = URL.createObjectURL(file);
      show(blobUrl);
    });
    remove.addEventListener('click', () => reset());
    const picker = {
      translate, reset,
      setDisabled(value) { box.disabled = value; },
      async value() {
        if (invalid) throw new Error(status.textContent);
        if (file && !uploadedUrl) {
          const body = new FormData();
          body.append('file', file);
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 60000);
          try {
            const response = await fetch('/api/notification-images', {
              method: 'POST', credentials: 'same-origin', body, signal: controller.signal
            });
            let data;
            try { data = await response.json(); }
            catch { throw new Error(t('API muat naik belum tersedia. Semak Pages Functions.', 'Upload API is unavailable. Check Pages Functions.')); }
            if (!response.ok) throw new Error(data.error || t('Muat naik gagal.', 'Upload failed.'));
            uploadedUrl = safeUrl(data.imageUrl);
            if (!uploadedUrl) throw new Error(t('URL gambar tidak sah.', 'Invalid image URL.'));
          } finally { clearTimeout(timeout); }
        }
        const imageUrl = file ? uploadedUrl : currentUrl;
        return { imageUrl: imageUrl || null, imageAlt: imageUrl ? alt.value.trim() : '' };
      },
      destroy() { release(); pickers.delete(picker); box.remove(); }
    };
    translate(); reset(initial); pickers.add(picker);
    return picker;
  }
  document.addEventListener('admin-language', () => pickers.forEach(picker => picker.translate()));
  window.NotificationImageAdmin = { mount, preview };
})();
