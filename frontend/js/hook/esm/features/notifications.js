// Bacaan disimpan per notifikasi pada pelayar ini, bukan ketika loceng dibuka.
const READ_KEY = 'sgm_read_notifications';
let initialized = false;
const timestampMs = value => value?.toMillis?.() || 0;
const permanent = item => item.lifetime === 'permanent' && item.expiresAt == null;

function safeLink(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const path = value === '/phones' ? 'index.html#phones-tab'
    : value === '/servis' ? 'index.html#services-tab' : value;
  try {
    const url = new URL(path, document.baseURI);
    return ['http:', 'https:'].includes(url.protocol) && url.origin === location.origin ? url.href : null;
  } catch (_) { return null; }
}

function safeImageUrl(value) {
  if (typeof value !== 'string' || value.length > 2000) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com'
      && !url.username && !url.password && !url.port ? url.href : null;
  } catch (_) { return null; }
}

function timeAgo(ms) {
  const en = document.documentElement.lang === 'en';
  const minutes = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (!minutes) return en ? 'Just now' : 'Sebentar tadi';
  if (minutes < 60) return en ? `${minutes} minutes ago` : `${minutes} minit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return en ? `${hours} hours ago` : `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  return en ? `${days} days ago` : `${days} hari lalu`;
}

let layoutPromise;

function showNotificationsTab(tabId) {
  window.showTab?.(tabId);
  document.querySelectorAll('.mobile-bottom-nav a[data-nav]').forEach(link => {
    link.classList.toggle('active', link.dataset.nav === tabId);
  });
}

export async function initNotifications() {
  const host = document.getElementById('notifications-tab');
  const bell = document.getElementById('notifications-bell');
  if (bell && !bell.dataset.notificationNavigation) {
    bell.dataset.notificationNavigation = 'true';
    bell.addEventListener('click', event => {
      event.preventDefault();
      showNotificationsTab('notifications-tab');
      initNotifications().catch(error => console.error('Notifikasi gagal dimuatkan:', error));
    });
  }
  if (host?.hasAttribute('data-notifications-module') && !host.querySelector('#notifications-list')) {
    if (!layoutPromise) {
      layoutPromise = (async () => {
        const en = document.documentElement.lang === 'en';
        const status = document.createElement('p');
        status.setAttribute('role', 'status');
        status.textContent = en ? 'Loading notifications…' : 'Memuatkan notifikasi…';
        host.replaceChildren(status);
        host.setAttribute('aria-busy', 'true');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        try {
          const response = await fetch(new URL('../../../../notifikasi.html', import.meta.url), {
            credentials: 'same-origin', signal: controller.signal
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const template = document.createElement('template');
          template.innerHTML = await response.text();
          if (!template.content.querySelector('#notifications-list') || !template.content.querySelector('#notification-detail')) {
            throw new Error('Invalid notifications fragment');
          }
          host.replaceChildren(template.content);
        } catch (error) {
          status.textContent = en ? 'Unable to load notifications.' : 'Notifikasi gagal dimuatkan.';
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'store-notification-back';
          retry.textContent = en ? 'Try again' : 'Cuba lagi';
          retry.addEventListener('click', () => {
            initNotifications().catch(error => console.error('Notifikasi gagal dimuatkan:', error));
          });
          host.replaceChildren(status, retry);
          throw error;
        } finally {
          clearTimeout(timeout);
          host.removeAttribute('aria-busy');
        }
      })();
    }
    try { await layoutPromise; } finally { layoutPromise = null; }
  }
  return initializeNotifications();
}

async function initializeNotifications() {
  const bell = document.getElementById('notifications-bell');
  const dot = document.getElementById('notifications-dot');
  const panel = document.getElementById('notifications-tab');
  const listView = document.getElementById('notifications-list-view');
  const detail = document.getElementById('notification-detail');
  const list = document.getElementById('notifications-list');
  let listScrollY = 0;
  const status = document.getElementById('notifications-status');
  const listTitle = document.getElementById('notifications-title');
  const back = document.getElementById('notification-detail-back');
  const detailTitle = document.getElementById('notification-detail-title');
  const detailTime = document.getElementById('notification-detail-time');
  const detailLifetime = document.getElementById('notification-detail-lifetime');
  const detailMessage = document.getElementById('notification-detail-message');
  const detailImage = document.getElementById('notification-detail-image');
  const article = detail?.querySelector('.store-notification-article');
  const failedImages = new Set();
  detailImage?.addEventListener('error', () => {
    failedImages.add(detailImage.getAttribute('src'));
    detailImage.hidden = true;
    article?.classList.remove('has-image');
  });
  const detailLink = document.getElementById('notification-detail-link');
  const markAll = document.getElementById('notifications-mark-all');
  if (initialized || (!panel && !bell)) return;
  initialized = true;
  let read = new Set();
  function loadRead() {
    try {
      const value = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
      if (Array.isArray(value)) read = new Set(value.filter(x => typeof x === 'string'));
    } catch (_) {}
  }
  loadRead();
  let notifications = [], loading = true, failed = false, expiryTimer, unsubscribe;
  let selectedId = null, returnItemId = null;
  let requestedId = panel ? new URL(location.href).searchParams.get('id') : null;
  const en = () => document.documentElement.lang === 'en';
  const readId = item => `${item.id}:${timestampMs(item.createdAt)}`;
  const text = (item, key) => {
    const values = en() ? [item[key + 'En'], item[key + 'Ms'], item[key]]
      : [item[key + 'Ms'], item[key], item[key + 'En']];
    return values.find(value => typeof value === 'string' && value.trim()) || '';
  };
  const visibleItems = () => notifications.filter(item => item.isActive === true
    && timestampMs(item.createdAt) > 0
    && (permanent(item) || timestampMs(item.expiresAt) > Date.now()))
    .sort((a, b) => timestampMs(b.createdAt) - timestampMs(a.createdAt));
  function markRead(items) {
    loadRead();
    items.forEach(item => read.add(readId(item)));
    try {
      localStorage.setItem(READ_KEY, JSON.stringify([...read]));
      localStorage.setItem('sgm_last_notif_seen', String(Date.now()));
    } catch (_) {}
    render();
  }
  function syncDetailLayout() {
    document.body.classList.toggle('notification-detail-open', !!panel && panel.classList.contains('active') && !detail.hidden);
  }
  function returnToList() {
    selectedId = null;
    requestedId = null;
    const url = new URL(location.href);
    url.searchParams.delete('id');
    window.history.replaceState(null, '', url);
    render();
    const row = [...list.querySelectorAll('[data-notification-id]')].find(node => node.dataset.notificationId === returnItemId);
    (row || listTitle).focus({ preventScroll: true });
    window.scrollTo({ top: listScrollY, behavior: 'instant' });
  }
  function notificationLink(item) {
    return safeLink(item.link || (item.type === 'stock' ? '/phones' : item.type === 'service' ? '/servis' : ''));
  }
  function openNotification(item) {
    if (!panel) return;
    listScrollY = panel.classList.contains('active') ? window.scrollY : 0;
    showNotificationsTab('notifications-tab');
    returnItemId = item.id;
    selectedId = item.id;
    const url = new URL(location.href);
    url.searchParams.set('id', item.id);
    window.history.replaceState(null, '', url);
    markRead([item]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    back.focus({ preventScroll: true });
  }
  function syncCardNotices() {
    const targets = new Map();
    for (const item of visibleItems()) {
      if (!['service', 'stock'].includes(item.type)) continue;
      const link = notificationLink(item);
      const id = link && new URL(link).searchParams.get('notificationTarget');
      if (!id) continue;
      const key = `${item.type}:${id}`;
      if (!targets.has(key)) targets.set(key, []);
      targets.get(key).push(item);
    }
    document.querySelectorAll('.service-card[data-service-id], [data-notification-phone-id]').forEach(card => {
      const key = card.hasAttribute('data-service-id') ? `service:${card.dataset.serviceId}` : `stock:${card.dataset.notificationPhoneId}`;
      const items = targets.get(key) || [];
      card.querySelectorAll('.store-card-notice').forEach(button => {
        if (!items.some(item => item.id === button.dataset.noticeId)) button.remove();
      });
      for (const item of items) {
        let button = [...card.querySelectorAll('.store-card-notice')].find(node => node.dataset.noticeId === item.id);
        if (!button) {
          button = document.createElement('button');
          button.type = 'button';
          button.className = 'store-card-notice';
          button.dataset.noticeId = item.id;
          button.addEventListener('click', event => {
            event.stopPropagation();
            const current = visibleItems().find(value => value.id === item.id);
            if (current) openNotification(current);
          });
          card.append(button);
        }
        button.textContent = `${en() ? 'Read admin message' : 'Baca mesej admin'}: ${text(item, 'title')}`;
      }
    });
  }
  window.addEventListener('store-notification-cards-rendered', syncCardNotices);
  markAll?.addEventListener('click', () => { markRead(visibleItems()); listTitle.focus(); });

  function scheduleExpiry(visible) {
    clearTimeout(expiryTimer);
    const expiries = visible.filter(item => !permanent(item)).map(item => timestampMs(item.expiresAt));
    if (expiries.length) expiryTimer = setTimeout(render, Math.min(2147483647, Math.max(1, Math.min(...expiries) - Date.now() + 1)));
  }

  function render() {
    const visible = visibleItems();
    syncCardNotices();
    scheduleExpiry(visible);
    const unread = visible.some(item => !read.has(readId(item)));
    if (dot) dot.hidden = !unread;
    bell?.setAttribute('aria-label', en() ? (unread ? 'Notifications: unread updates' : 'Notifications')
      : (unread ? 'Notifikasi: belum dibaca' : 'Notifikasi'));
    if (!panel) return;
    list.hidden = !visible.length;
    listTitle.textContent = en() ? 'Store notifications' : 'Notifikasi Kedai';
    document.getElementById('notification-detail-back-text').textContent = en() ? 'Back to notifications' : 'Kembali ke senarai notifikasi';
    markAll.textContent = en() ? 'Mark all as read' : 'Tandakan semua telah dibaca';
    markAll.hidden = !unread;
    status.textContent = failed ? (en() ? 'Unable to load. Reload to retry.' : 'Gagal memuatkan. Muat semula untuk cuba lagi.')
      : loading ? (en() ? 'Loading…' : 'Memuatkan…')
        : !visible.length ? (en() ? 'No current notifications.' : 'Tiada notifikasi terkini.') : '';
    status.hidden = !status.textContent;
    const selected = visible.find(item => item.id === selectedId);
    if (!selected) selectedId = null;
    listView.hidden = !!selected;
    detail.hidden = !selected;
    syncDetailLayout();
    if (detailImage) {
      const imageUrl = safeImageUrl(selected?.imageUrl);
      const showImage = !!imageUrl && !failedImages.has(imageUrl);
      detailImage.hidden = !showImage;
      article?.classList.toggle('has-image', showImage);
      detailImage.alt = typeof selected?.imageAlt === 'string' ? selected.imageAlt : '';
      if (showImage) {
        if (detailImage.getAttribute('src') !== imageUrl) detailImage.src = imageUrl;
      } else detailImage.removeAttribute('src');
    }
    if (selected) {
      detailTitle.textContent = text(selected, 'title');
      detailMessage.textContent = text(selected, 'message');
      detailTime.dateTime = new Date(timestampMs(selected.createdAt)).toISOString();
      detailTime.textContent = timeAgo(timestampMs(selected.createdAt));
      detailLifetime.textContent = permanent(selected)
        ? (en() ? 'Duration: Permanent until admin deletes' : 'Tempoh: Kekal sehingga admin padam')
        : (en() ? 'Duration: 7 days' : 'Tempoh: 7 hari');
      const link = notificationLink(selected);
      detailLink.hidden = !link;
      if (link) detailLink.href = link;
      else detailLink.removeAttribute('href');
      detailLink.textContent = selected.type === 'service' ? (en() ? 'View service' : 'Lihat servis berkaitan')
        : selected.type === 'stock' ? (en() ? 'View phone' : 'Lihat telefon berkaitan')
          : (en() ? 'Open related link' : 'Buka pautan berkaitan');
    }
    // Kekalkan fokus pada item semasa kemas kini masa/bahasa/data.
    const focusedId = list.contains(document.activeElement) ? document.activeElement.closest('[data-notification-id]')?.dataset.notificationId : null;
    list.replaceChildren();
    for (const item of visible) {
      const row = document.createElement('li');
      const content = document.createElement('button');
      const isRead = read.has(readId(item));
      content.className = `store-notification-row${isRead ? '' : ' is-unread'}`;
      content.dataset.notificationId = item.id;
      content.type = 'button';
      const icon = document.createElement('span');
      const category = item.type === 'service' ? 'service' : item.type === 'stock' ? 'stock' : 'general';
      icon.className = `store-notification-icon is-${category}`;
      icon.setAttribute('aria-hidden', 'true');
      const glyph = document.createElement('i');
      glyph.className = category === 'service' ? 'fas fa-tools' : category === 'stock' ? 'fas fa-mobile-screen-button' : 'fas fa-bullhorn';
      icon.append(glyph);
      const body = document.createElement('span');
      body.className = 'store-notification-content';
      const title = document.createElement('span');
      title.className = 'store-notification-title';
      title.textContent = text(item, 'title');
      const message = document.createElement('span');
      message.className = 'store-notification-preview';
      const preview = text(item, 'message').replace(/\s+/g, ' ').trim();
      message.textContent = preview.length > 100 ? `${preview.slice(0, 100)}…` : preview;
      const readLabel = isRead ? (en() ? 'Read' : 'Telah dibaca') : (en() ? 'Unread' : 'Belum dibaca');
      content.setAttribute('aria-label', `${text(item, 'title')} — ${readLabel} — ${timeAgo(timestampMs(item.createdAt))} — ${en() ? 'Open notification' : 'Buka notifikasi'}`);
      const time = document.createElement('time');
      time.className = 'store-notification-time';
      time.dateTime = new Date(timestampMs(item.createdAt)).toISOString();
      time.textContent = timeAgo(timestampMs(item.createdAt));
      const meta = document.createElement('span');
      meta.className = 'store-notification-meta';
      meta.append(time);
      if (!isRead) {
        const unreadDot = document.createElement('span');
        unreadDot.className = 'store-notification-unread-dot';
        unreadDot.setAttribute('aria-hidden', 'true');
        meta.append(unreadDot);
      }
      body.append(title, message);
      content.append(icon, body, meta);
      content.addEventListener('click', () => openNotification(item));
      row.append(content);
      list.append(row);
    }
    if (focusedId && !selected) {
      [...list.querySelectorAll('[data-notification-id]')].find(node => node.dataset.notificationId === focusedId)?.focus({ preventScroll: true });
    }
  }
  back?.addEventListener('click', returnToList);
  detailLink?.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const url = new URL(detailLink.href);
    const tabId = url.hash.slice(1);
    const indexUrl = new URL('index.html', document.baseURI);
    if (url.origin !== location.origin || ![location.pathname, indexUrl.pathname].includes(url.pathname)
      || !['phones-tab', 'services-tab'].includes(tabId)) return;
    event.preventDefault();
    const current = new URL(location.href);
    current.searchParams.delete('id');
    for (const key of ['notificationType', 'notificationTarget']) {
      current.searchParams.delete(key);
      if (url.searchParams.has(key)) current.searchParams.set(key, url.searchParams.get(key));
    }
    current.hash = url.hash;
    window.history.replaceState(null, '', current);
    showNotificationsTab(tabId);
    window.dispatchEvent(new Event('store-notification-target'));
  });
  const tabObserver = new MutationObserver(() => {
    if (!panel.classList.contains('active')) {
      selectedId = null;
      requestedId = null;
      const url = new URL(location.href);
      if (url.searchParams.has('id')) {
        url.searchParams.delete('id');
        window.history.replaceState(null, '', url);
      }
      render();
    } else syncDetailLayout();
  });
  if (panel) tabObserver.observe(panel, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel?.classList.contains('active') && selectedId) {
      event.preventDefault();
      returnToList();
    }
  });
  window.addEventListener('pageshow', () => { loadRead(); render(); });
  window.addEventListener('storage', event => {
    if (event.key === READ_KEY || event.key === null) { read = new Set(); loadRead(); render(); }
  });
  const observer = new MutationObserver(render);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
  const timer = setInterval(render, 60000);
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    unsubscribe?.(); clearTimeout(expiryTimer); clearInterval(timer); observer.disconnect(); tabObserver.disconnect();
    window.removeEventListener('store-notification-cards-rendered', syncCardNotices);
  });
  try {
    const { collection, query, where, onSnapshot } = await window.ensureFirestoreFns();
    unsubscribe = onSnapshot(query(collection(window.db, 'store_notifications'), where('isActive', '==', true)), snapshot => {
      notifications = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      loading = false; failed = false;
      if (requestedId) {
        const item = visibleItems().find(value => value.id === requestedId);
        requestedId = null;
        if (item) { openNotification(item); return; }
        const url = new URL(location.href);
        url.searchParams.delete('id');
        window.history.replaceState(null, '', url);
      }
      render();
    }, error => {
      console.error('Gagal membaca notifikasi:', error);
      loading = false; failed = true; notifications = []; render();
    });
  } catch (error) { loading = false; failed = true; render(); throw error; }
}
