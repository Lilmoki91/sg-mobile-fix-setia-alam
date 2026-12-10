import { translations } from '../i18n/translations.js';

export function initServiceFilters() {
  const buttons = document.querySelectorAll('.filter-btn');
  const counter = document.getElementById('visibleCount');
  const searchInput = document.getElementById('service-search');
  const clearBtn = document.getElementById('clear-search');
  const searchStatus = document.getElementById('search-status');
  const scrollContainer = document.getElementById('serviceScrollContainer') || document.getElementById('cardsContainer');
  if (!scrollContainer || scrollContainer.dataset.filtersReady) return;
  scrollContainer.dataset.filtersReady = 'true';

  let activeCategory = document.querySelector('.filter-btn.active')?.dataset.filter || 'all';
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

  function applyFilter() {
    const query = (searchInput?.value || '').trim();
    const terms = normalize(query).split(' ').filter(Boolean);
    let visibleCount = 0;

    scrollContainer.querySelectorAll('.service-card').forEach(card => {
      const categories = normalize(card.dataset.category).split(' ');
      const text = normalize(card.dataset.search || [
        card.querySelector('.service-card-title')?.textContent,
        card.querySelector('.service-card-desc')?.textContent,
        card.dataset.category
      ].join(' '));
      const visible = (activeCategory === 'all' || categories.includes(activeCategory))
        && terms.every(term => text.includes(term));
      card.classList.toggle('hidden', !visible);
      card.style.display = visible ? '' : 'none';
      if (visible) visibleCount++;
    });

    buttons.forEach(button => {
      const active = button.dataset.filter === activeCategory;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const t = translations[document.documentElement.lang] || translations.ms;
    if (counter) counter.textContent = visibleCount;
    if (searchInput) searchInput.placeholder = t.SearchPlaceholder;
    if (clearBtn) clearBtn.classList.toggle('hidden', !query);
    if (searchStatus) {
      searchStatus.textContent = !query ? '' : visibleCount
        ? `${visibleCount} ${t.SearchStatus} "${query}"`
        : t.SearchResultNone;
    }
  }

  function onUserFilter() {
    applyFilter();
    scrollContainer.scrollLeft = 0;
  }

  // Pembaharuan Firebase/bahasa mesti menggunakan nilai input dan kategori semasa.
  window.reapplyServiceFilter = applyFilter;
  searchInput?.addEventListener('input', onUserFilter);
  searchInput?.addEventListener('keydown', event => {
    if (event.key === 'Escape') { searchInput.value = ''; onUserFilter(); }
    if (event.key === 'Enter') { event.preventDefault(); searchInput.blur(); }
  });
  clearBtn?.addEventListener('click', () => {
    if (searchInput) searchInput.value = '';
    onUserFilter();
    searchInput?.focus();
  });
  buttons.forEach(button => button.addEventListener('click', () => {
    activeCategory = button.dataset.filter || 'all';
    onUserFilter();
  }));

  const languageObserver = new MutationObserver(applyFilter);
  languageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  applyFilter();
}
