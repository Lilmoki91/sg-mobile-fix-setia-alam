// scroll dot senarai media sosial

export function initSocialDots() {
  const container = document.getElementById('socialScrollContainer');
  const dotsContainer = document.getElementById('socialDotsContainer');
  if (!container || !dotsContainer || dotsContainer.dataset.initialized) return;

  const items = [...container.querySelectorAll('.social-item')];
  if (!items.length) return;
  dotsContainer.dataset.initialized = 'true';
  dotsContainer.replaceChildren();

  // Sasaran dipadankan dengan snap-center dan had skrol sebenar.
  function targetLeft(item) {
    const bounds = container.getBoundingClientRect();
    const itemBounds = item.getBoundingClientRect();
    const center = container.scrollLeft + itemBounds.left - bounds.left
      - container.clientLeft + itemBounds.width / 2 - container.clientWidth / 2;
    return Math.max(0, Math.min(center, container.scrollWidth - container.clientWidth));
  }

  const dots = items.map((item, index) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'social-scroll-dot';
    dot.setAttribute('aria-label', item.textContent.trim());
    dot.setAttribute('aria-controls', 'socialScrollContainer');
    dot.setAttribute('aria-current', index === 0 ? 'true' : 'false');
    dot.addEventListener('click', () => {
      container.scrollTo({
        left: targetLeft(item),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    });
    dotsContainer.appendChild(dot);
    return dot;
  });

  function updateActiveDot() {
    if (!container.clientWidth) return;
    let activeIndex = 0;
    let closest = Infinity;
    items.forEach((item, index) => {
      const distance = Math.abs(container.scrollLeft - targetLeft(item));
      if (distance < closest) {
        closest = distance;
        activeIndex = index;
      }
    });
    dots.forEach((dot, index) => {
      dot.setAttribute('aria-current', index === activeIndex ? 'true' : 'false');
    });
  }

  let frame = 0;
  function scheduleUpdate() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      updateActiveDot();
    });
  }

  container.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate, { passive: true });
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(scheduleUpdate);
    observer.observe(container);
    items.forEach(item => observer.observe(item));
  }
  updateActiveDot();
}
