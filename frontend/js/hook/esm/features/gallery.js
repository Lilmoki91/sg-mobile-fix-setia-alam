let galleryObserver = null;
let openLightboxFn = () => {};

export function initGallery(managedImages = null) {
  const container = document.getElementById('gambarScrollContainer');
  const dotsContainer = document.getElementById('galleryDotsContainer');
  if (!container || !dotsContainer) return;

  galleryObserver?.disconnect();
  const images = Array.isArray(managedImages) ? managedImages : [];

  container.replaceChildren();
  dotsContainer.replaceChildren();
  const dotElements = [];

  images.forEach(([src, alt], index) => {
    const wrapper = document.createElement('button');
    wrapper.type = 'button';
    wrapper.setAttribute('aria-label', `Besarkan gambar / Enlarge image: ${alt || index + 1}`);
    wrapper.className = 'relative snap-center flex-shrink-0 cursor-pointer group';
    wrapper.style.cssText = 'width: 250px;';

    const image = document.createElement('img');
    image.src = src;
    image.alt = alt;
    image.loading = 'lazy';
    image.className = 'w-full h-auto object-contain rounded-xl shadow-md transition-transform duration-300 group-hover:scale-[1.02]';
    image.style.cssText = 'background: #f3f4f6;';

    const fsIconBtn = document.createElement('span');
    fsIconBtn.setAttribute('aria-hidden', 'true');
    fsIconBtn.className = 'absolute top-2 right-2 bg-black/60 text-white rounded-lg p-2 transition-all opacity-80 group-hover:opacity-100 shadow-md';
    fsIconBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"/></svg>`;

    wrapper.appendChild(image);
    wrapper.appendChild(fsIconBtn);
    container.appendChild(wrapper);

    wrapper.addEventListener('click', () => openLightboxFn(src, alt));

    const dot = document.createElement('button');
    dot.className = `h-2.5 rounded-full transition-all duration-300 ${index === 0 ? 'w-7 bg-blue-600' : 'w-2.5 bg-gray-300 hover:bg-gray-400'}`;
    dot.setAttribute('aria-label', `Pergi ke gambar ${index + 1}`);
    dot.addEventListener('click', () => wrapper.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }));
    dotsContainer.appendChild(dot);
    dotElements.push({ wrapper, dot });
  });

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const activeIndex = dotElements.findIndex(item => item.wrapper === entry.target);
      dotElements.forEach((item, idx) => {
        item.dot.className = idx === activeIndex
          ? 'h-2 w-5 bg-blue-600 rounded-full transition-all duration-300'
          : 'h-2 w-2 bg-gray-300 hover:bg-gray-400 rounded-full transition-all duration-300';
      });
    });
  }, { root: container, threshold: 0.6 });

  galleryObserver = observer;
  dotElements.forEach(item => observer.observe(item.wrapper));
}

export function initLightboxControls() {
  const modal = document.getElementById('lightbox-modal');
  const viewport = document.getElementById('lightbox-container');
  const img = document.getElementById('lightbox-img');
  const minus = document.getElementById('lightbox-zoom-out');
  const plus = document.getElementById('lightbox-zoom-in');
  const reset = document.getElementById('lightbox-zoom-reset');
  const fs = document.getElementById('lightbox-fs');
  const hint = document.getElementById('lightbox-hint');
  if (!modal || !viewport || !img || modal.dataset.initialized) return;
  modal.dataset.initialized = 'true';
  const english = () => document.documentElement.lang === 'en';
  let zoom = 1, x = 0, y = 0, width = 0, height = 0, loaded = false, opener;
  const pointers = new Map();

  function paint() {
    const maxX = Math.max(0, (width * zoom - viewport.clientWidth) / 2);
    const maxY = Math.max(0, (height * zoom - viewport.clientHeight) / 2);
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
    img.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${zoom})`;
    reset.textContent = `${Math.round(zoom * 100)}%`;
    minus.disabled = !loaded || zoom <= 1;
    plus.disabled = !loaded || zoom >= 4;
    reset.disabled = !loaded;
    viewport.classList.toggle('is-zoomed', zoom > 1);
  }
  function fit() {
    if (!modal.open || !loaded || !img.naturalWidth) return;
    const ratio = Math.min(viewport.clientWidth / img.naturalWidth, viewport.clientHeight / img.naturalHeight);
    width = img.naturalWidth * ratio; height = img.naturalHeight * ratio;
    img.style.width = `${width}px`; img.style.height = `${height}px`;
    paint();
  }
  function setZoom(value) {
    if (!loaded) return;
    zoom = Math.max(1, Math.min(4, value));
    paint();
  }
  function imageReady() {
    if (!modal.open || !img.naturalWidth) return;
    loaded = true; fit(); img.style.visibility = '';
    hint.textContent = english()
      ? 'Pinch or use + / − to zoom. Drag the image when zoomed in.'
      : 'Cubit atau gunakan + / − untuk zum. Seret gambar apabila dizum.';
  }
  openLightboxFn = (src, alt = '') => {
    if (!modal.open) opener = document.activeElement;
    zoom = 1; x = y = width = height = 0; loaded = false; pointers.clear();
    img.style.visibility = 'hidden';
    img.alt = alt || (english() ? 'Shop image' : 'Gambar kedai');
    hint.textContent = english() ? 'Loading image…' : 'Memuatkan gambar…';
    img.src = src;
    if (!modal.open) modal.showModal();
    paint();
    if (img.complete && img.naturalWidth) imageReady();
  };
  window.openLightbox = openLightboxFn;
  img.addEventListener('load', imageReady);
  img.addEventListener('error', () => {
    if (!modal.open) return;
    loaded = false; paint();
    hint.textContent = english() ? 'Unable to load image. Close and try again.' : 'Gambar tidak dapat dimuatkan. Tutup dan cuba semula.';
  });
  new ResizeObserver(fit).observe(viewport);
  minus.addEventListener('click', () => setZoom(zoom - .5));
  plus.addEventListener('click', () => setZoom(zoom + .5));
  reset.addEventListener('click', () => { x = y = 0; setZoom(1); });
  document.getElementById('lightbox-close').addEventListener('click', () => modal.close());
  modal.addEventListener('close', () => {
    pointers.clear(); loaded = false; img.removeAttribute('src');
    if (document.fullscreenElement === modal) document.exitFullscreen().catch(() => {});
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  fs.disabled = !modal.requestFullscreen || !document.fullscreenEnabled;
  fs.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === modal) await document.exitFullscreen();
      else await modal.requestFullscreen();
    } catch {
      hint.textContent = english() ? 'Fullscreen is not available in this browser.' : 'Skrin penuh tidak tersedia dalam pelayar ini.';
    }
  });
  document.addEventListener('fullscreenchange', () => {
    fs.setAttribute('aria-pressed', String(document.fullscreenElement === modal));
    fit();
  });
  modal.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=') { event.preventDefault(); setZoom(zoom + .5); }
    if (event.key === '-') { event.preventDefault(); setZoom(zoom - .5); }
    if (event.key === '0') { event.preventDefault(); x = y = 0; setZoom(1); }
  });
  viewport.addEventListener('dblclick', () => setZoom(zoom > 1 ? 1 : 2));
  viewport.addEventListener('wheel', event => {
    event.preventDefault();
    if (event.deltaY) setZoom(zoom + (event.deltaY < 0 ? .25 : -.25));
  }, { passive: false });
  viewport.addEventListener('pointerdown', event => {
    if (!loaded || (event.pointerType === 'mouse' && event.button !== 0)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const before = [...pointers.values()], previous = pointers.get(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = [...pointers.values()];
    if (after.length === 2) {
      const distance = points => Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const oldDistance = distance(before);
      if (oldDistance > 0) zoom = Math.max(1, Math.min(4, zoom * distance(after) / oldDistance));
      x += (event.clientX - previous.x) / 2; y += (event.clientY - previous.y) / 2;
    } else if (after.length === 1 && zoom > 1) {
      x += event.clientX - previous.x; y += event.clientY - previous.y;
    }
    paint();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
    viewport.addEventListener(type, event => pointers.delete(event.pointerId));
  });
}
