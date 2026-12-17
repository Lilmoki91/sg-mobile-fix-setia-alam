import { initPromotions } from './promotions.js?v=1';

// Status bacaan disimpan per akaun di Firestore, bukan dalam storan sesi pelayar.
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

function navigateStoreLink(event, href) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const url = new URL(href);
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
  let read = new Set(), readUid = null, readVersion = 0, readReady = false;
  let readUnsubscribe, readError = '', savingReads = 0;
  async function syncReads() {
    const uid = window.sgmAuth?.current?.uid || null;
    if (uid === readUid && (readUnsubscribe || !uid)) return;
    const version = ++readVersion;
    readUnsubscribe?.(); readUnsubscribe = null;
    readUid = uid; read = new Set(); readReady = false; readError = ''; savingReads = 0;
    render();
    if (!uid) return;
    try {
      const { collection, query, where, onSnapshot } = await window.ensureFirestoreFns();
      if (version !== readVersion) return;
      readUnsubscribe = onSnapshot(query(collection(window.db, 'notification_reads'), where('ownerUid', '==', uid)), snapshot => {
        if (version !== readVersion || snapshot.metadata.hasPendingWrites) return;
        read = new Set(snapshot.docs.map(record => {
          const data = record.data();
          return `${data.notificationId}:${data.createdAtMs}`;
        }));
        readReady = true; readError = ''; render();
      }, error => {
        if (version !== readVersion) return;
        console.error('Gagal membaca status pengumuman:', error);
        readUnsubscribe?.(); readUnsubscribe = null;
        readReady = false;
        readError = 'load'; render();
      });
    } catch (error) {
      if (version !== readVersion) return;
      console.error('Gagal menyambung status pengumuman:', error);
      readError = 'load'; render();
    }
  }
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
  const promotions = initPromotions({ text, imageUrl: safeImageUrl, linkFor: notificationLink, navigate: navigateStoreLink });
  const activeItems = () => notifications.filter(item => item.isActive === true
    && timestampMs(item.createdAt) > 0
    && (permanent(item) || timestampMs(item.expiresAt) > Date.now()))
    .sort((a, b) => timestampMs(b.createdAt) - timestampMs(a.createdAt));
  const visibleItems = () => activeItems().filter(item => item.type === 'announcement');
  async function markRead(items) {
    const uid = readUid, version = readVersion;
    if (!uid || window.sgmAuth?.current?.uid !== uid) return;
    const unreadItems = items.filter(item => !read.has(readId(item)));
    if (!unreadItems.length) { render(); return; }
    savingReads++; readError = ''; render();
    try {
      const { doc, setDoc, serverTimestamp } = await window.ensureFirestoreFns();
      if (version !== readVersion || window.sgmAuth?.current?.uid !== uid) return;
      await Promise.all(unreadItems.map(item => setDoc(doc(window.db, 'notification_reads',
        `${encodeURIComponent(uid)}:${encodeURIComponent(item.id)}`), {
        ownerUid: uid, notificationId: item.id,
        createdAtMs: timestampMs(item.createdAt), readAt: serverTimestamp()
      })));
      if (version !== readVersion) return;
      unreadItems.forEach(item => read.add(readId(item)));
    } catch (error) {
      if (version !== readVersion) return;
      console.error('Gagal menyimpan status pengumuman:', error);
      readError = 'save';
    } finally {
      if (version === readVersion) { savingReads--; render(); }
    }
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
    return safeLink(item.link) || safeLink(item.type === 'stock' ? '/phones' : item.type === 'service' ? '/servis' : '');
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
  markAll?.addEventListener('click', () => { markRead(visibleItems()); listTitle.focus(); });

  function scheduleExpiry(visible) {
    clearTimeout(expiryTimer);
    const expiries = visible.filter(item => !permanent(item)).map(item => timestampMs(item.expiresAt));
    if (expiries.length) expiryTimer = setTimeout(render, Math.min(2147483647, Math.max(1, Math.min(...expiries) - Date.now() + 1)));
  }

  function render() {
    const active = activeItems();
    const visible = active.filter(item => item.type === 'announcement');
    promotions.render(active.filter(item => ['service', 'stock'].includes(item.type)));
    scheduleExpiry(active);
    const unread = readReady && visible.some(item => !read.has(readId(item)));
    if (dot) dot.hidden = !unread;
    bell?.setAttribute('aria-label', en() ? (unread ? 'Announcements: unread updates' : 'Announcements')
      : (unread ? 'Pengumuman: belum dibaca' : 'Pengumuman'));
    if (!panel) return;
    list.hidden = !visible.length;
    listTitle.textContent = en() ? 'Announcements' : 'Pengumuman';
    document.getElementById('notification-detail-back-text').textContent = en() ? 'Back to announcements' : 'Kembali ke pengumuman';
    markAll.textContent = en() ? 'Mark all as read' : 'Tandakan semua telah dibaca';
    markAll.hidden = !unread;
    markAll.disabled = savingReads > 0;
    status.textContent = readError ? (en()
      ? 'Read status could not be loaded or saved. Check your connection and reopen the announcement to retry.'
      : 'Status bacaan gagal dimuatkan atau disimpan. Semak sambungan dan buka semula pengumuman untuk cuba lagi.')
      : savingReads ? (en() ? 'Saving read status…' : 'Menyimpan status bacaan…')
      : readUid && !readReady ? (en() ? 'Loading read status…' : 'Memuatkan status bacaan…')
      : failed ? (en() ? 'Unable to load. Reload to retry.' : 'Gagal memuatkan. Muat semula untuk cuba lagi.')
      : loading ? (en() ? 'Loading…' : 'Memuatkan…')
        : !visible.length ? (en() ? 'No current announcements.' : 'Tiada pengumuman terkini.') : '';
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
      const isUnread = readReady && !isRead;
      content.className = `store-notification-row${isUnread ? ' is-unread' : ''}`;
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
      const readLabel = !readReady ? (en() ? 'Read status unavailable' : 'Status bacaan belum tersedia')
        : isRead ? (en() ? 'Read' : 'Telah dibaca') : (en() ? 'Unread' : 'Belum dibaca');
      content.setAttribute('aria-label', `${text(item, 'title')} — ${readLabel} — ${timeAgo(timestampMs(item.createdAt))} — ${en() ? 'Open notification' : 'Buka notifikasi'}`);
      const time = document.createElement('time');
      time.className = 'store-notification-time';
      time.dateTime = new Date(timestampMs(item.createdAt)).toISOString();
      time.textContent = timeAgo(timestampMs(item.createdAt));
      const meta = document.createElement('span');
      meta.className = 'store-notification-meta';
      meta.append(time);
      if (isUnread) {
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
  detailLink?.addEventListener('click', event => navigateStoreLink(event, detailLink.href));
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
  document.addEventListener('sgm-auth-changed', () => { syncReads(); });
  window.addEventListener('pageshow', () => { syncReads(); render(); });
  window.addEventListener('online', () => { syncReads(); });
  const observer = new MutationObserver(render);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
  syncReads();
  window.sgmAuth?.ready?.then(() => syncReads());
  const timer = setInterval(render, 60000);
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    unsubscribe?.(); readUnsubscribe?.(); clearTimeout(expiryTimer); clearInterval(timer); observer.disconnect(); tabObserver.disconnect();
  });
  try {
    const { collection, query, where, onSnapshot } = await window.ensureFirestoreFns();
    unsubscribe = onSnapshot(query(collection(window.db, 'store_notifications'), where('isActive', '==', true)), snapshot => {
      notifications = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      loading = false; failed = false;
      if (requestedId) {
        const item = activeItems().find(value => value.id === requestedId);
        requestedId = null;
        if (item?.type === 'announcement') { openNotification(item); return; }
        const url = new URL(location.href);
        url.searchParams.delete('id');
        if (item && ['service', 'stock'].includes(item.type)) {
          url.hash = 'home-tab';
          window.history.replaceState(null, '', url);
          render();
          showNotificationsTab('home-tab');
          promotions.focusItem(item.id);
          return;
        }
        window.history.replaceState(null, '', url);
      }
      render();
    }, error => {
      console.error('Gagal membaca notifikasi:', error);
      loading = false; failed = true; notifications = []; render();
    });
  } catch (error) { loading = false; failed = true; render(); throw error; }
}
