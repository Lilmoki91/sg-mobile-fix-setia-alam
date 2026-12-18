// All Firebase credentials stay in memory. The durable session is an HttpOnly cookie.
(function () {
  'use strict';
  const adminPage = !!document.getElementById('admin-dashboard');
  let current = null, sdk, auth, googleAuth, widget, siteKey, timer, deleting = false, loginFlow = false;
  let generation = 0, loginStarting = false, loginAvailable = false;
  function updateLoginButton() {
    const button = el('google');
    if (!button) return;
    button.hidden = !loginAvailable || deleting || logoutPending;
    button.disabled = !loginAvailable || loginStarting || loginFlow || logoutPending;
    button.setAttribute('aria-busy', String(loginStarting || loginFlow));
  }
  const logoutKey = 'sgm-logout-pending-' + (adminPage ? 'admin' : 'pelanggan');
  let logoutPending = false, logoutPromise = null;
  try { logoutPending = localStorage.getItem(logoutKey) === '1'; } catch (_) {}
  function setLogoutPending(value) {
    logoutPending = value;
    try { if (value) localStorage.setItem(logoutKey, '1'); else localStorage.removeItem(logoutKey); } catch (_) {}
  }
  function logoutUI(busy, failed = false) {
    const target = adminPage ? document.getElementById('login-error') : el('message');
    let button = document.getElementById('auth-logout-retry');
    if (!button && target) {
      button = document.createElement('button');
      button.id = 'auth-logout-retry'; button.type = 'button';
      button.className = 'auth-button';
      button.textContent = 'Cuba logout semula';
      button.addEventListener('click', () => logout().catch(() => {}));
      target.after(button);
    }
    if (button) { button.hidden = !failed; button.disabled = busy; }
    updateLoginButton();
    if (el('retry')) el('retry').hidden = true;
  }
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('sgm-auth-events') : null;
  const overlay = document.getElementById('auth-overlay');
  const el = id => document.getElementById('auth-' + id);
  const message = value => {
    const target = adminPage ? document.getElementById('login-error') : el('message');
    if (!target) return;
    target.textContent = adminPage ? (window.AdminI18n?.t?.(value) ?? value) : value;
    if (adminPage) target.classList.toggle('hidden', !value);
    else target.hidden = !value;
  };
  // Prevents the "checking session" screen from hanging forever on a slow/resumed mobile connection.
  function withTimeout(promise, ms, text) {
    let timeout;
    return Promise.race([promise, new Promise((_, reject) => {
      timeout = setTimeout(() => { const e = new Error(text); e.status = 0; reject(e); }, ms);
    })]).finally(() => clearTimeout(timeout));
  }
  const NETWORK_MESSAGE = 'Sambungan lambat atau terputus. Sesi anda masih disimpan. Sila cuba semula.';
  async function api(path, data, timeout = data === undefined ? 15000 : 30000) {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), timeout);
    try {
      let response, raw;
      try {
        response = await fetch('/api/auth/' + path, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal, ...(data !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) });
        raw = await response.text();
      } catch (_) { const e = new Error(NETWORK_MESSAGE); e.status = 0; throw e; }
      let result;
      try { result = JSON.parse(raw); } catch (_) {}
      if (!response.ok || !result || typeof result !== 'object') {
        const endpoint = '/api/auth/' + path;
        const text = response.status === 404
          ? `API login tidak dijumpai (${endpoint}). Pentadbir perlu menyemak deployment Pages Functions dan laluan Cloudflare; mencuba login Google semula tidak membaiki ralat ini.`
          : typeof result?.error === 'string' ? result.error
          : `Respons API tidak sah (${endpoint}). Semak deployment Pages Functions atau sekatan Cloudflare.`;
        const referenceId = typeof result?.requestId === 'string' ? result.requestId : response.headers.get('CF-Ray');
        const reference = referenceId ? ` Rujukan: ${referenceId}.` : '';
        const e = new Error(`${text} (HTTP ${response.status}).${reference}`);
        // Preserve 5xx status even when Cloudflare returns an HTML error page.
        e.status = response.ok ? 502 : response.status;
        throw e;
      }
      return result;
    } finally { clearTimeout(deadline); }
  }
  let initPromise = null;
  // Retryable: a failed init (e.g. offline at app resume) is not cached.
  function initialize() {
    if (!initPromise) {
      initPromise = withTimeout((async () => {
        // Do not wait for Firestore to load; the session check only needs Firebase Auth.
        const apps = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js');
        const nextSdk = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js');
        const app = apps.getApps().length ? apps.getApp() : apps.initializeApp(window.firebaseConfig);
        const nextAuth = nextSdk.getAuth(app);
        const nextGoogle = nextSdk.getAuth(apps.getApps().find(a => a.name === 'google-login') || apps.initializeApp(window.firebaseConfig, 'google-login'));
        await Promise.all([nextSdk.setPersistence(nextAuth, nextSdk.inMemoryPersistence), nextSdk.setPersistence(nextGoogle, nextSdk.inMemoryPersistence)]);
        sdk = nextSdk; auth = nextAuth; googleAuth = nextGoogle;
      })(), 20000, NETWORK_MESSAGE).catch(error => { initPromise = null; throw error; });
    }
    return initPromise;
  }
  function notify() { document.dispatchEvent(new CustomEvent('sgm-auth-changed', { detail: current })); }
  function lock() {
    loginAvailable = false;
    current = null; generation++; clearTimeout(timer);
    if (!adminPage) {
      document.documentElement.classList.add('auth-locked');
      overlay.hidden = false;
      el('delete').hidden = true; el('cancel').hidden = true; el('google').hidden = true;
      if (el('retry')) el('retry').hidden = true;
      el('title').textContent = 'Selamat datang';
      el('intro').textContent = '';
      el('intro').hidden = true;
    }
    if (widget !== undefined && window.turnstile) { window.turnstile.remove(widget); widget = undefined; }
    deleting = false; loginFlow = false;
    updateLoginButton();
    window.cachedBookings = []; window.cachedBookingsReady = false;
    document.getElementById('booking-list')?.replaceChildren();
    document.getElementById('booking-form')?.reset();
    if (el('profile')) el('profile').textContent = '';
    notify();
  }
  async function accept(data, version = ++generation) {
    if (version !== generation || logoutPending) return;
    await withTimeout(sdk.signInWithCustomToken(auth, data.customToken), 20000, NETWORK_MESSAGE);
    if (version !== generation) return;
    // Do not retain the custom token returned by the backend.
    current = { uid: data.uid, role: data.role, profile: data.profile, expiresAt: data.expiresAt };
    loginAvailable = false;
    updateLoginButton();
    if (!adminPage) {
      document.documentElement.classList.remove('auth-locked'); overlay.hidden = true;
      const name = document.getElementById('booking-name');
      if (name && !name.value) name.value = data.profile?.nama || '';
      if (el('profile')) el('profile').textContent = data.profile?.nama || data.profile?.email || data.uid;
    }
    notify();
    clearTimeout(timer);
    // A relative server-derived duration is cosmetic; backend + Rules enforce the deadline.
    timer = setTimeout(() => { lock(); sdk.signOut(auth).catch(() => {}); message('Sesi 24 jam telah tamat. Sila login semula.'); location.reload(); }, Math.max(0, Date.parse(data.expiresAt) - Date.parse(data.serverNow)));
  }
  let restoring = null, retryTimer = null, retries = 0;
  const retryButton = () => el('retry');
  function restore() {
    if (logoutPending) return logout().catch(() => null);
    if (restoring) return restoring;
    if (!current) {
      loginAvailable = false;
      updateLoginButton();
      message(adminPage ? 'Menyemak sesi selamat…' : '');
    }
    const version = generation;
    clearTimeout(retryTimer);
    if (retryButton()) retryButton().hidden = true;
    restoring = (async () => {
      try {
        // Diagnose the backend before loading Firebase; a 404 is not an SDK/login failure.
        const data = await api(adminPage ? 'admin-session' : 'session');
        if (version !== generation) return current;
        await initialize();
        // Keep the same attempt ID through Firebase sign-in so its errors reach this catch.
        if (version === generation) { await accept(data, version); retries = 0; }
      } catch (error) {
        if (version === generation) {
          // Only 401/403 invalidate the session. Other errors keep the cookie intact;
          // a missing endpoint needs deployment repair, not repeated automatic retries.
          const invalid = error.status === 401 || error.status === 403;
          if (!invalid && current) return current; // already signed in; a brief network drop must not log the user out
          lock();
          // Only a confirmed invalid session should offer a new Google login.
          loginAvailable = invalid;
          updateLoginButton();
          // Show recovery immediately, even if Firebase cleanup is slow.
          if (auth) sdk.signOut(auth).catch(() => {});
          message(error.status === 401 ? 'Sila login untuk meneruskan.' : error.message);
          if (!invalid && !adminPage) {
            if (retryButton()) retryButton().hidden = false;
            if ((error.status === 0 || error.status >= 500) && retries < 3) {
              retries++; retryTimer = setTimeout(() => restore(), 3000 * retries);
            }
          }
        }
      }
      return current;
    })().finally(() => { restoring = null; });
    return restoring;
  }
  async function clearBrowser() {
    try { window.closeMenu?.(); } catch (_) {}
    try {
      // Preserve only non-secret logout intent, including the other role's pending logout.
      const pending = ['sgm-logout-pending-admin', 'sgm-logout-pending-pelanggan']
        .filter(key => localStorage.getItem(key) === '1');
      localStorage.clear();
      pending.forEach(key => localStorage.setItem(key, '1'));
      sessionStorage.clear();
    } catch (_) {}
    const tasks = [];
    if ('caches' in window) tasks.push(withTimeout((async () => {
      await Promise.all((await caches.keys()).map(k => caches.delete(k)));
    })(), 5000, NETWORK_MESSAGE));
    // Cache cleanup must not block Firebase sign-out or the logout result indefinitely.
    if (sdk) tasks.push(...[auth, googleAuth].filter(Boolean).map(instance =>
      withTimeout(Promise.resolve().then(() => sdk.signOut(instance)), 5000, NETWORK_MESSAGE)));
    await Promise.allSettled(tasks);
    // The HTTP cache needs no clearing: HTML and API responses are served no-store.
  }
  // The logout response can be lost or stalled after the server already deleted the session.
  // Only a 401 from the session endpoint proves that the session is gone.
  async function sessionGone() {
    try { await api(adminPage ? 'admin-session' : 'session'); return false; }
    catch (e) { return e.status === 401; }
  }
  function logout(broadcast = true) {
    if (logoutPromise) return logoutPromise;
    setLogoutPending(true);
    clearTimeout(retryTimer);
    lock(); logoutUI(true);
    message('Sedang logout. Sila tunggu…');
    logoutPromise = (async () => {
      // Local cleanup must not delay the server request or depend on SDK initialization.
      const cleanup = clearBrowser().catch(error => console.warn('Local logout cleanup:', error.message));
      let error;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          // One session deletion, plus an OAuth token request if needed.
          const result = await api(adminPage ? 'admin-logout' : 'logout', {}, 45000);
          if (result.success !== true) {
            const e = new Error('Server tidak mengesahkan logout.'); e.status = 502; throw e;
          }
          error = null; break;
        } catch (e) {
          error = e;
          if (e.status !== 0 && !(e.status >= 500)) break;
          if (await sessionGone()) { error = null; break; }
          if (attempt === 0) {
            message('Sambungan terganggu. Mencuba logout semula…');
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        }
      }
      await cleanup;
      if (error) {
        logoutUI(false, true);
        const detail = error.status === 0 ? 'Permintaan logout terputus atau tamat masa. Semak sambungan internet.' : error.message;
        message('Logout belum disahkan oleh server. Akses laman dikunci. ' + detail + ' Tekan “Cuba logout semula”.');
        throw error;
      }
      setLogoutPending(false);
      if (broadcast) { channel?.postMessage({ type: 'logout', role: adminPage ? 'admin' : 'pelanggan' }); try { localStorage.setItem('sgm-logout-event', JSON.stringify({ role: adminPage ? 'admin' : 'pelanggan', nonce: crypto.randomUUID() })); } catch (_) {} }
      // Reload only after the server confirms revocation and cookie removal.
      location.reload();
    })().finally(() => { logoutPromise = null; });
    return logoutPromise;
  }
  async function loadTurnstile() {
    if (!siteKey) siteKey = (await api('config')).siteKey;
    if (!window.turnstile) {
      await new Promise((resolve, reject) => {
        window.sgmTurnstileReady = resolve;
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=sgmTurnstileReady';
        script.onerror = () => reject(new Error('Turnstile gagal dimuatkan.'));
        document.head.append(script);
      });
    }
  }
  async function googleLogin() {
    await ready;
    if (logoutPending) throw new Error('Selesaikan logout dahulu. Tekan “Cuba logout semula”.');
    await initialize();
    const provider = new sdk.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
    return (await sdk.signInWithPopup(googleAuth, provider)).user;
  }
  async function challenge(user, action) {
    const challengeVersion = generation;
    await loadTurnstile();
    if (challengeVersion !== generation || logoutPending) return;
    let verifying = false;
    if (widget !== undefined) window.turnstile.remove(widget);
    widget = window.turnstile.render(el('turnstile'), {
      sitekey: siteKey, action,
      callback: async captchaToken => {
        if (verifying || challengeVersion !== generation || logoutPending) return;
        verifying = true;
        const version = generation;
        message(action === 'login' ? 'Mengesahkan akses…' : 'Memadam akaun…');
        try {
          const idToken = await user.getIdToken(true);
          const data = await api(action === 'login' ? 'login' : 'delete-account', { idToken, captchaToken });
          if (version !== generation) return;
          if (action === 'login') {
            await accept(data);
            loginFlow = false;
            updateLoginButton();
            if (widget !== undefined) { window.turnstile.remove(widget); widget = undefined; }
            sdk.signOut(googleAuth).catch(() => {});
          } else {
            lock(); await clearBrowser(); channel?.postMessage({ type: 'logout', role: 'pelanggan' });
            try { localStorage.setItem('sgm-logout-event', JSON.stringify({ role: 'pelanggan', nonce: crypto.randomUUID() })); } catch (_) {}
            message('Akaun dan tempahan anda telah dipadam.');
            location.reload();
          }
        } catch (error) {
          if (version !== generation) return;
          message(error.message);
          if (action === 'login') {
            if (widget !== undefined) { window.turnstile.remove(widget); widget = undefined; }
            loginFlow = false;
            updateLoginButton();
          } else if (widget !== undefined) {
            window.turnstile.reset(widget);
          }
        } finally { verifying = false; }
      },
      'error-callback': () => { message('CAPTCHA gagal. Pengesahan akan dicuba semula.'); },
      'expired-callback': () => { message('CAPTCHA tamat. Sila sahkan semula.'); },
      'timeout-callback': () => {
        message('CAPTCHA tamat masa. Sila lengkapkan pengesahan semula.');
        if (!verifying && challengeVersion === generation && widget !== undefined) window.turnstile.reset(widget);
      }
    });
  }
  const ready = restore();
  window.sgmAuth = {
    ready,
    get current() { return current; },
    async require() { await ready; if (!current || !auth.currentUser) throw new Error('Login dan CAPTCHA diperlukan.'); return current; },
    async adminLogin(password) {
      await ready;
      if (logoutPending) throw new Error('Selesaikan logout dahulu. Tekan “Cuba logout semula”.');
      if (restoring) await restoring;
      loginFlow = true;
      try {
        // Retry SDK initialization if the initial session check failed offline.
        await initialize();
        const data = await api('admin-login', { password });
        await accept(data);
      } finally { loginFlow = false; }
    },
    logout,
    requestDeletion,
    refresh: restore
  };
  el('google')?.addEventListener('click', async () => {
    if (!loginAvailable || current || loginStarting || loginFlow || logoutPending) return;
    loginStarting = true;
    updateLoginButton();
    message('');
    try {
      await ready;
      if (restoring) await restoring;
      if (!loginAvailable || current || logoutPending) return;
      clearTimeout(retryTimer);
      loginFlow = true;
      updateLoginButton();
      const user = await googleLogin();
      message('Login Google berjaya. Sila lengkapkan CAPTCHA.');
      await challenge(user, 'login');
    } catch (error) {
      loginFlow = false;
      message(error.message);
    } finally {
      // Rendering CAPTCHA is not the end of login; its callback releases the button.
      loginStarting = false;
      updateLoginButton();
    }
  });
  document.getElementById('customer-logout')?.addEventListener('click', () => logout().catch(() => {}));
  function requestDeletion() {
    const english = document.documentElement.lang === 'en';
    if (!current || !confirm(english ? 'Permanently delete your account and ALL your bookings?' : 'Padam akaun dan SEMUA tempahan anda secara kekal?')) return;
    deleting = true;
    overlay.hidden = false; document.documentElement.classList.add('auth-locked');
    el('title').textContent = 'Padam akaun'; el('intro').hidden = false; el('intro').textContent = 'Sahkan akaun Google yang sama dan selesaikan CAPTCHA baharu. Tindakan ini tidak boleh dibatalkan.';
    el('google').hidden = true; el('delete').hidden = false; el('cancel').hidden = false; message('');
    if (english) {
      el('title').textContent = 'Delete account';
      el('intro').textContent = 'Verify the same Google account and complete a new CAPTCHA. This action cannot be undone.';
      el('delete').textContent = 'Verify Google to delete account';
      el('cancel').textContent = 'Cancel deletion';
    } else {
      el('delete').textContent = 'Sahkan Google untuk padam akaun';
      el('cancel').textContent = 'Batal pemadaman';
    }
  }
  document.getElementById('customer-delete')?.addEventListener('click', requestDeletion);
  el('delete')?.addEventListener('click', async () => {
    el('delete').disabled = true;
    try { const user = await googleLogin(); if (user.uid !== current?.uid) throw new Error('Pilih akaun Google yang sama.'); await challenge(user, 'delete_account'); }
    catch (e) { message(e.message); } finally { el('delete').disabled = false; }
  });
  el('cancel')?.addEventListener('click', () => {
    if (widget !== undefined) { window.turnstile.remove(widget); widget = undefined; }
    deleting = false; overlay.hidden = true; document.documentElement.classList.remove('auth-locked');
    sdk.signOut(googleAuth).catch(() => {});
  });
  function remoteLogout(data) {
    if (data?.type === 'logout' && data.role === (adminPage ? 'admin' : 'pelanggan')) {
      setLogoutPending(false);
      lock(); clearBrowser().finally(() => location.reload());
    }
  }
  window.addEventListener('storage', event => {
    if (event.key === logoutKey && event.newValue === '1') {
      logoutPending = true; clearTimeout(retryTimer); lock(); logoutUI(false, true);
      if (sdk && auth) sdk.signOut(auth).catch(() => {});
      message('Logout sedang diproses. Akses laman dikunci sehingga server mengesahkannya.');
    }
  });
  if (channel) channel.onmessage = event => remoteLogout(event.data);
  window.addEventListener('storage', event => { if (event.key === 'sgm-logout-event' && event.newValue) { try { remoteLogout({ type: 'logout', ...JSON.parse(event.newValue) }); } catch (_) {} } });
  setInterval(() => { if (current && !document.hidden && !deleting && !loginFlow) restore(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !deleting && !loginFlow) { retries = 0; ready.then(restore); } });
  // Network came back after the app was reopened offline/slow: re-check the saved session automatically.
  window.addEventListener('online', () => { if (!current && !deleting && !loginFlow) { retries = 0; restore(); } });
  retryButton()?.addEventListener('click', () => { retries = 0; message(adminPage ? 'Menyemak sesi selamat…' : ''); restore(); });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      const pending = restoring || ready;
      lock();
      message(adminPage ? 'Menyemak sesi selamat…' : '');
      // Wait for the invalidated attempt to finish before starting a fresh one.
      pending.then(restore);
    }
  });
})();
