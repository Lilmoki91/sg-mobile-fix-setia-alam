import { showTab } from './nav.js';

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

export async function initNotifications() {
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
  const detailLink = document.getElementById('notification-detail-link');
  const markAll = document.getElementById('notifications-mark-all');
  if (initialized || !bell || !dot || !panel || !list || !status || !listTitle || !back || !markAll) return;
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
  let selectedId = null, previousTab = 'home-tab', returnItemId = null;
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
    document.body.classList.toggle('notification-detail-open',
      panel.classList.contains('active') && !detail.hidden);
  }
  function activate(tab) {
    showTab(tab);
    syncDetailLayout();
    document.querySelectorAll('.mobile-bottom-nav a[data-nav]').forEach(a => {
      a.classList.toggle('active', a.dataset.nav === tab);
    });
  }
  function returnToList() {
    selectedId = null;
    render();
    const row = [...list.querySelectorAll('[data-notification-id]')].find(node => node.dataset.notificationId === returnItemId);
    (row || listTitle).focus({ preventScroll: true });
    window.scrollTo({ top: listScrollY, behavior: 'instant' });
  }
  function notificationLink(item) {
    return safeLink(item.link || (item.type === 'stock' ? '/phones' : item.type === 'service' ? '/servis' : ''));
  }
  function openNotification(item) {
    if (!panel.classList.contains('active')) {
      previousTab = document.querySelector('#main-content > .tab-content.active')?.id || 'home-tab';
    }
    listScrollY = panel.classList.contains('active') ? window.scrollY : 0;
    window.dispatchEvent(new Event('store-notifications-open'));
    returnItemId = item.id;
    selectedId = item.id;
    markRead([item]);
    activate('notifications-tab');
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
  function followLink(link) {
    const url = new URL(link);
    const tab = url.hash.slice(1);
    if (url.pathname === location.pathname && ['phones-tab', 'services-tab'].includes(tab)) {
      window.history.pushState(null, '', url.href);
      activate(tab);
      window.dispatchEvent(new Event('store-notification-target'));
    } else window.location.href = link;
  }
  markAll.addEventListener('click', () => { markRead(visibleItems()); listTitle.focus(); });

  function render() {
    const visible = visibleItems();
    syncCardNotices();
    list.hidden = !visible.length;
    const unread = visible.some(item => !read.has(readId(item)));
    dot.hidden = !unread;
    bell.setAttribute('aria-label', en() ? (unread ? 'Notifications: unread updates' : 'Notifications')
      : (unread ? 'Notifikasi: belum dibaca' : 'Notifikasi'));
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
    if (selected) {
      detailTitle.textContent = text(selected, 'title');
      detailMessage.textContent = text(selected, 'message');
      detailTime.dateTime = new Date(timestampMs(selected.createdAt)).toISOString();
      detailTime.textContent = timeAgo(timestampMs(selected.createdAt));
      detailLifetime.textContent = permanent(selected)
        ? (en() ? 'Duration: Permanent' : 'Tempoh: Kekal')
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
    clearTimeout(expiryTimer);
    const expiries = visible.filter(item => !permanent(item)).map(item => timestampMs(item.expiresAt));
    if (expiries.length) expiryTimer = setTimeout(render, Math.min(2147483647, Math.max(1, Math.min(...expiries) - Date.now() + 1)));
  }
  bell.addEventListener('click', () => {
    // Semak sebelum acara menutup chatbot: tab aktif mungkin terlindung di belakangnya.
    const chatbotWasOpen = document.getElementById('chatbot-window')?.classList.contains('visible') === true;
    window.dispatchEvent(new Event('store-notifications-open'));
    if (panel.classList.contains('active') && !chatbotWasOpen) {
      if (selectedId) returnToList();
      else { activate(previousTab); bell.focus(); }
      return;
    }
    if (!panel.classList.contains('active')) {
      previousTab = document.querySelector('#main-content > .tab-content.active')?.id || 'home-tab';
    }
    selectedId = null;
    render();
    activate('notifications-tab');
    listTitle.focus();
  });
  back.addEventListener('click', returnToList);
  detailLink.addEventListener('click', event => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault(); followLink(detailLink.href);
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.classList.contains('active')) {
      event.preventDefault();
      if (selectedId) returnToList();
      else { activate(previousTab); bell.focus(); }
    }
  });
  const tabObserver = new MutationObserver(() => {
    bell.setAttribute('aria-expanded', String(panel.classList.contains('active')));
    syncDetailLayout();
  });
  tabObserver.observe(panel, { attributes: true, attributeFilter: ['class'] });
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
      loading = false; failed = false; render();
    }, error => {
      console.error('Gagal membaca notifikasi:', error);
      loading = false; failed = true; notifications = []; render();
    });
  } catch (error) { loading = false; failed = true; render(); throw error; }
}
