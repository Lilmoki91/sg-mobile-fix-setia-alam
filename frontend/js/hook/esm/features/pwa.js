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

  const displayMode = window.matchMedia('(display-mode: standalone)');
  const isStandalone = () => displayMode.matches || navigator.standalone === true;
  let busy = false;
  let dismissed = false;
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
        installing: 'Memasang…'
      },
      en: {
        title: 'Install SG Mobile Fix App',
        description: 'Quick access directly from your device Home Screen.',
        install: 'Install App', later: 'Not now', close: 'Close',
        unavailable: 'Direct installation is not yet available from this browser, or the app is already installed.',
        insecure: 'PWA installation requires HTTPS.',
        error: 'Unable to start installation.',
        installing: 'Installing…'
      }
    };
    return texts[document.documentElement.lang] || texts.ms;
  }

  function updateUI() {
    const t = getTexts();
    if (title) title.textContent = t.title;
    if (description) description.textContent = t.description;
    if (buttonLabel) buttonLabel.textContent = busy ? t.installing : t.install;
    if (closeLink) closeLink.textContent = t.later;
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
    // Hanya paparkan apabila pelayar mengesahkan pemasangan tersedia.
    if (isStandalone() || !deferredPrompt || dismissed || busy) return;
    if (overlay.style.display === 'flex') return;
    previousFocus = document.activeElement;
    updateUI();
    overlay.style.display = 'flex';
    closeBtn?.focus();
  }

  function dismiss() {
    dismissed = true;
    hideOverlay();
  }

  refreshPwaInstall = () => {
    updateUI();
    if (isStandalone() || !deferredPrompt) {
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
      const controls = [closeBtn, installBtn, closeLink].filter(button => button && !button.disabled);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  });

  installBtn.addEventListener('click', async () => {
    if (busy) return;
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
    if (isStandalone()) hideOverlay();
  }
  displayMode.addEventListener?.('change', checkStandalone);
  checkStandalone();
  new MutationObserver(updateUI).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  updateUI();

  // Tunggu beforeinstallprompt; aplikasi terpasang tidak memerlukan overlay.
  refreshPwaInstall();
}
