import { showToast } from '../core/utils.js';

let deferredPrompt = null;
let refreshPwaInstall = () => {};

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  refreshPwaInstall();
});

export async function initServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  try {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch (error) {
    console.warn('Service worker tidak dapat didaftarkan:', error);
  }
}

export function initPwaInstall() {
  const overlay = document.getElementById('install-overlay');
  const closeBtn = document.getElementById('close-overlay-btn');
  const closeLink = document.getElementById('close-overlay-link');
  const installBtn = document.getElementById('install-btn-overlay');
  if (!overlay || !installBtn || overlay.dataset.initialized) return;
  overlay.dataset.initialized = 'true';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');

  const title = overlay.querySelector('[data-i18n-key="PwaTitle"]');
  const description = overlay.querySelector('[data-i18n-key="PwaDesc"]');
  const buttonLabel = installBtn.querySelector('span');
  [title, description, buttonLabel, closeLink].forEach(el => el?.removeAttribute('data-i18n-key'));

  const iosGuide = document.getElementById('pwa-ios-guide');
  // iPadOS boleh menggunakan user agent desktop (Mac).
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const manualIOS = isIOS && !!iosGuide;
  const guideDismissKey = 'sg-pwa-ios-guide-dismissed-v1';
  const displayMode = window.matchMedia('(display-mode: standalone)');
  const isStandalone = () => displayMode.matches || navigator.standalone === true;
  let busy = false;
  let dismissed = false;
  if (manualIOS) {
    try { dismissed = localStorage.getItem(guideDismissKey) === 'true'; } catch (_) {}
  }
  overlay.classList.toggle('pwa-ios-mode', manualIOS);
  let previousFocus = null;

  function getTexts() {
    const texts = {
      ms: {
        title: 'Pasang App SG Mobile Fix',
        description: 'Akses pantas terus dari skrin utama peranti anda.',
        install: 'Install App', later: 'Tidak sekarang', close: 'Tutup',
        unavailable: 'Pemasangan terus belum tersedia daripada pelayar ini, atau aplikasi sudah dipasang.',
        insecure: 'Pemasangan PWA memerlukan laman HTTPS.',
        error: 'Pemasangan tidak dapat dimulakan.',
        installing: 'Memasang…',
        iosDescription: 'Simpan SG Mobile Fix pada skrin utama dengan 3 langkah mudah.',
        understood: 'Saya faham',
        ios: {
          heading: 'Pasang pada iPhone / iPad',
          step1: '1. Buka dalam Safari',
          detail1: 'Jika menggunakan pelayar lain, salin pautan laman ini dan buka dalam Safari.',
          step2: '2. Tekan Kongsi (Share)',
          detail2: 'Cari ikon kotak dengan anak panah ke atas dalam menu atau bar alat Safari.',
          step3: '3. Tambah ke Skrin Utama',
          detail3: 'Pilih “Add to Home Screen”, kemudian “Add”. Jika ada pilihan “Open as Web App”, aktifkannya.',
          tip: 'Selepas ditambah, buka SG Mobile Fix melalui ikon pada skrin utama.',
          note: 'iOS memerlukan langkah manual ini. Menutup panduan tidak memasang aplikasi.'
        }
      },
      en: {
        title: 'Install SG Mobile Fix App',
        description: 'Quick access directly from your device Home Screen.',
        install: 'Install App', later: 'Not now', close: 'Close',
        unavailable: 'Direct installation is not yet available from this browser, or the app is already installed.',
        insecure: 'PWA installation requires HTTPS.',
        error: 'Unable to start installation.',
        installing: 'Installing…',
        iosDescription: 'Keep SG Mobile Fix on your Home Screen in 3 easy steps.',
        understood: 'Got it',
        ios: {
          heading: 'Install on iPhone / iPad',
          step1: '1. Open in Safari',
          detail1: 'Using another browser? Copy this page’s link and open it in Safari.',
          step2: '2. Tap Share',
          detail2: 'Look for the square with an upward arrow in the Safari menu or toolbar.',
          step3: '3. Add to Home Screen',
          detail3: 'Choose “Add to Home Screen”, then “Add”. Enable “Open as Web App” if that option appears.',
          tip: 'Once added, open SG Mobile Fix from the icon on your Home Screen.',
          note: 'iOS requires these manual steps. Closing this guide does not install the app.'
        }
      }
    };
    return texts[document.documentElement.lang] || texts.ms;
  }

  function updateUI() {
    const t = getTexts();
    if (title) title.textContent = t.title;
    if (description) description.textContent = manualIOS ? t.iosDescription : t.description;
    if (buttonLabel) buttonLabel.textContent = busy ? t.installing : t.install;
    if (closeLink) closeLink.textContent = manualIOS ? t.understood : t.later;
    installBtn.hidden = manualIOS;
    if (iosGuide) {
      iosGuide.hidden = !manualIOS;
      iosGuide.querySelectorAll('[data-pwa-ios]').forEach(el => {
        el.textContent = t.ios[el.dataset.pwaIos];
      });
    }
    closeBtn?.setAttribute('aria-label', t.close);
    overlay.setAttribute('aria-label', t.title);
    installBtn.disabled = busy || !deferredPrompt;
    installBtn.title = deferredPrompt ? '' : (window.isSecureContext ? t.unavailable : t.insecure);
    installBtn.style.opacity = installBtn.disabled ? '0.6' : '1';
    installBtn.style.cursor = busy ? 'wait' : (installBtn.disabled ? 'not-allowed' : 'pointer');
  }

  function hideOverlay() {
    const wasVisible = overlay.style.display === 'flex';
    overlay.style.display = 'none';
    if (wasVisible && previousFocus?.isConnected) previousFocus.focus();
  }

  function showOverlay() {
    // iOS memaparkan panduan sahaja; pemasangan native memerlukan prompt pelayar.
    if (isStandalone() || (!manualIOS && !deferredPrompt) || dismissed || busy) return;
    if (overlay.style.display === 'flex') return;
    previousFocus = document.activeElement;
    updateUI();
    overlay.style.display = 'flex';
    closeBtn?.focus();
  }

  function rememberIOSGuide() {
    if (!manualIOS) return;
    dismissed = true;
    try { localStorage.setItem(guideDismissKey, 'true'); } catch (_) {}
  }

  function dismiss() {
    dismissed = true;
    rememberIOSGuide();
    hideOverlay();
  }

  refreshPwaInstall = () => {
    updateUI();
    if (isStandalone() || (!manualIOS && !deferredPrompt)) {
      hideOverlay();
    } else {
      showOverlay();
    }
  };
  closeBtn?.addEventListener('click', dismiss);
  closeLink?.addEventListener('click', dismiss);
  overlay.addEventListener('click', event => { if (event.target === overlay) dismiss(); });
  overlay.addEventListener('keydown', event => {
    if (event.key === 'Escape') dismiss();
    if (event.key === 'Tab') {
      const controls = [closeBtn, installBtn, closeLink].filter(button => button && !button.disabled && !button.hidden);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  });

  installBtn.addEventListener('click', async () => {
    if (busy || manualIOS) return;
    if (isStandalone()) { hideOverlay(); return; }
    if (!deferredPrompt) return;
    const prompt = deferredPrompt;
    deferredPrompt = null;
    busy = true;
    updateUI();
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') hideOverlay();
    } catch (error) {
      showToast(getTexts().error);
    } finally {
      busy = false;
      refreshPwaInstall();
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    hideOverlay();
    updateUI();
  });

  function checkStandalone() {
    if (isStandalone()) {
      rememberIOSGuide();
      hideOverlay();
    }
  }
  displayMode.addEventListener?.('change', checkStandalone);
  checkStandalone();
  new MutationObserver(updateUI).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  updateUI();

  // Safari iOS tiada beforeinstallprompt; tunjuk panduan kecuali sudah ditutup.
  refreshPwaInstall();
}
