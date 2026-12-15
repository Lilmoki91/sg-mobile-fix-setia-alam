// Paparan promosi berkongsi snapshot notifikasi, tanpa mengubah status bacaan.
export function initPromotions({ text, imageUrl, linkFor, navigate }) {
  const section = document.getElementById('home-promotions');
  const track = document.getElementById('promotions-track');
  const dots = document.getElementById('promotions-dots');
  if (!section || !track || !dots) return { render() {}, focusItem() {} };
  const en = () => document.documentElement.lang === 'en';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let signature = '', pages = [], frame = 0;
  const failedImages = new Set();

  function updateCurrent() {
    if (!pages.length) return;
    let current = 0;
    pages.forEach((left, index) => {
      if (Math.abs(track.scrollLeft - left) < Math.abs(track.scrollLeft - pages[current])) current = index;
    });
    [...dots.children].forEach((dot, index) => dot.setAttribute('aria-current', String(index === current)));
  }
  function layoutDots() {
    if (section.hidden || !track.clientWidth) return;
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    const start = track.firstElementChild?.offsetLeft || 0;
    pages = [];
    for (const card of track.children) {
      const left = Math.min(max, Math.max(0, card.offsetLeft - start));
      if (!pages.length || left - pages[pages.length - 1] > 2) pages.push(left);
    }
    dots.hidden = max < 2 || pages.length < 2;
    const focused = dots.contains(document.activeElement) ? [...dots.children].indexOf(document.activeElement) : -1;
    dots.replaceChildren();
    pages.forEach((left, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', en() ? `Promotion position ${index + 1} of ${pages.length}` : `Kedudukan promosi ${index + 1} daripada ${pages.length}`);
      button.setAttribute('aria-controls', 'promotions-track');
      button.addEventListener('click', () => track.scrollTo({ left, behavior: reduced() ? 'instant' : 'smooth' }));
      dots.append(button);
    });
    if (focused >= 0 && !dots.hidden) dots.children[Math.min(focused, dots.children.length - 1)]?.focus({ preventScroll: true });
    updateCurrent();
  }
  function scheduleDots() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(layoutDots);
  }
  track.addEventListener('scroll', updateCurrent, { passive: true });
  track.addEventListener('keydown', event => {
    if (event.target !== track || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let left;
    if (event.key === 'Home') left = 0;
    else if (event.key === 'End') left = track.scrollWidth;
    else if (event.key === 'ArrowRight') left = pages.find(value => value > track.scrollLeft + 2) ?? track.scrollWidth;
    else left = [...pages].reverse().find(value => value < track.scrollLeft - 2) ?? 0;
    track.scrollTo({ left, behavior: reduced() ? 'instant' : 'smooth' });
  });
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleDots) : null;
  resize?.observe(track);
  window.addEventListener('resize', scheduleDots);
  const homeObserver = new MutationObserver(scheduleDots);
  homeObserver.observe(document.getElementById('home-tab'), { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    resize?.disconnect(); homeObserver.disconnect(); cancelAnimationFrame(frame);
    window.removeEventListener('resize', scheduleDots);
  });

  return {
    render(items) {
      const next = JSON.stringify([en(), items.map(item => [item.id, item.type, text(item, 'title'), text(item, 'message'), item.imageUrl, item.imageAlt, linkFor(item)])]);
      if (next === signature) return;
      signature = next;
      const focused = track.contains(document.activeElement) ? document.activeElement.closest('[data-promotion-id]')?.dataset.promotionId : null;
      const oldScroll = track.scrollLeft;
      const cards = [];
      document.getElementById('promotions-title').textContent = en() ? 'Promotions' : 'Promosi';
      track.setAttribute('aria-label', en() ? 'Service and phone promotions. Swipe or use arrow keys.' : 'Promosi servis dan telefon. Leret atau gunakan kekunci anak panah.');
      dots.setAttribute('aria-label', en() ? 'Choose a promotion' : 'Pilih promosi');
      for (const item of items) {
        const card = document.createElement('article');
        card.className = 'promotion-card';
        card.dataset.promotionId = item.id;
        const media = document.createElement('div');
        media.className = 'promotion-media';
        const fallback = document.createElement('span');
        fallback.className = 'promotion-placeholder';
        fallback.setAttribute('aria-hidden', 'true');
        const glyph = document.createElement('i');
        glyph.className = item.type === 'stock' ? 'fas fa-mobile-screen-button' : 'fas fa-tools';
        fallback.append(glyph);
        media.append(fallback);
        const src = imageUrl(item.imageUrl);
        if (src && !failedImages.has(src)) {
          const image = document.createElement('img');
          image.alt = typeof item.imageAlt === 'string' ? item.imageAlt : '';
          image.loading = 'lazy'; image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
          image.addEventListener('load', () => { fallback.hidden = true; });
          image.addEventListener('error', () => { failedImages.add(src); image.remove(); fallback.hidden = false; });
          image.src = src;
          media.append(image);
        }
        const body = document.createElement('div');
        body.className = 'promotion-body';
        const category = document.createElement('p');
        category.className = 'promotion-category';
        category.textContent = item.type === 'stock' ? (en() ? 'Phones for Sale' : 'Telefon Dijual') : (en() ? 'Phone Services' : 'Servis Telefon');
        const title = document.createElement('h3');
        title.textContent = text(item, 'title');
        const caption = document.createElement('p');
        caption.className = 'promotion-caption';
        caption.textContent = text(item, 'message');
        body.append(category, title, caption);
        const link = linkFor(item);
        if (link) {
          const cta = document.createElement('a');
          cta.className = 'promotion-cta';
          cta.href = link;
          const label = item.type === 'stock' ? (en() ? 'View Phone' : 'Lihat Telefon') : (en() ? 'View Services' : 'Lihat Servis');
          cta.textContent = label;
          cta.setAttribute('aria-label', `${label}: ${text(item, 'title')}`);
          const arrow = document.createElement('span');
          arrow.textContent = ' →'; arrow.setAttribute('aria-hidden', 'true'); cta.append(arrow);
          cta.addEventListener('click', event => navigate(event, cta.href));
          body.append(cta);
        }
        card.append(media, body);
        cards.push(card);
      }
      track.replaceChildren(...cards);
      section.hidden = !items.length;
      if (!items.length) dots.replaceChildren();
      track.scrollLeft = oldScroll;
      if (focused) {
        const card = cards.find(node => node.dataset.promotionId === focused);
        (card?.querySelector('a') || track).focus({ preventScroll: true });
      }
      scheduleDots();
    },
    focusItem(id) {
      const card = [...track.children].find(node => node.dataset.promotionId === id);
      if (!card) return;
      requestAnimationFrame(() => {
        track.scrollLeft = card.offsetLeft - track.firstElementChild.offsetLeft;
        section.scrollIntoView({ block: 'start', behavior: reduced() ? 'instant' : 'smooth' });
        (card.querySelector('a') || track).focus({ preventScroll: true });
        layoutDots();
      });
    }
  };
}
