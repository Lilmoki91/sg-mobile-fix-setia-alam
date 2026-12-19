// ============================================================
// 📱 SERVICE CARDS UI - Guna Firebase
// ============================================================
// services-ui.js

(function() {
  'use strict';

  let servicesCache = [];
  let servicesStarted = false;

  // Kawalan asas mesti berfungsi walaupun import modul lain lewat atau gagal.
  function initServiceFilters() {
    const container = document.getElementById('cardsContainer');
    if (!container || container.dataset.filtersReady === 'true') return;
    const buttons = document.querySelectorAll('#services-tab .filter-btn');
    const input = document.getElementById('service-search');
    const clear = document.getElementById('clear-search');
    const counter = document.getElementById('visibleCount');
    const status = document.getElementById('search-status');
    let category = 'all';
    const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

    function applyFilter() {
      const query = normalize(input?.value);
      const terms = query.split(' ').filter(Boolean);
      let count = 0;
      container.querySelectorAll('.service-card').forEach(card => {
        const categories = normalize(card.dataset.category).split(/[\s,;]+/);
        const text = normalize(card.dataset.search || [
          card.dataset.title, card.dataset.desc, card.dataset.category,
          card.querySelector('.service-card-title')?.textContent,
          card.querySelector('.service-card-desc')?.textContent
        ].join(' '));
        const visible = (category === 'all' || categories.includes(category))
          && terms.every(term => text.includes(term));
        card.hidden = !visible;
        card.classList.toggle('hidden', !visible);
        card.style.display = visible ? '' : 'none';
        if (visible) count++;
      });
      buttons.forEach(button => {
        const active = button.dataset.filter === category;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      const en = document.documentElement.lang === 'en';
      const t = window.translations?.[en ? 'en' : 'ms'] || {};
      if (counter) counter.textContent = count;
      if (input) {
        input.placeholder = t.SearchPlaceholder || (en ? 'Search services...' : 'Cari perkhidmatan...');
        input.setAttribute('aria-label', en ? 'Search services' : 'Cari perkhidmatan');
      }
      if (clear) {
        clear.hidden = !input?.value.length;
        clear.classList.toggle('hidden', clear.hidden);
        clear.setAttribute('aria-label', en ? 'Clear search' : 'Kosongkan carian');
      }
      if (status) {
        const empty = t.SearchResultNone || (en ? 'No services found.' : 'Tiada perkhidmatan dijumpai.');
        status.textContent = query
          ? (count ? `${count} ${t.SearchStatus || (en ? 'results found for' : 'keputusan ditemui untuk')} "${input.value.trim()}"` : empty)
          : (category !== 'all' && !count ? empty : '');
      }
    }

    function onFilter() {
      applyFilter();
      container.scrollLeft = 0;
    }
    function clearSearch() {
      if (input) input.value = '';
      onFilter();
      input?.focus();
    }
    input?.addEventListener('input', onFilter);
    input?.addEventListener('change', onFilter);
    input?.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); clearSearch(); }
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        onFilter();
        input.blur();
      }
    });
    clear?.addEventListener('click', clearSearch);
    buttons.forEach(button => {
      button.type = 'button';
      button.addEventListener('click', () => {
        category = normalize(button.dataset.filter) || 'all';
        onFilter();
      });
    });
    window.reapplyServiceFilter = applyFilter;
    new MutationObserver(applyFilter).observe(document.documentElement, {
      attributes: true, attributeFilter: ['lang']
    });
    container.dataset.filtersReady = 'true';
    applyFilter();
  }

  window.initServiceFilters = initServiceFilters;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initServiceFilters, { once: true });
  } else {
    initServiceFilters();
  }

  // Jenis Firebase tidak semuanya sama dengan awalan kunci translations.js.
  const translationKeys = {
    battery: ['Battery', 'WhatsAppBattery'], camera: ['Camera', 'WhatsAppCamera'],
    casing: ['Casing', 'WhatsAppCasing'], charging: ['ChargingPort', 'WhatsAppCharging'],
    diagnostic: ['Diagnostic', 'WhatsAppDiagnostic'], speaker: ['Speaker', 'WhatsAppSpeaker'],
    power: ['PowerButton', 'WhatsAppPower'], screen: ['Screen', 'WhatsAppScreen'],
    software: ['Software', 'WhatsAppSoftware'], tablet: ['Tablet', 'WhatsAppTablet'],
    water: ['WaterDamage', 'WhatsAppWater'], button: ['ButtonOriginal', 'WhatsAppButton'],
    backglass: ['Backglass', 'WhatsAppBackglass'], watch: ['iWatch', 'WhatsAppWatch'],
    faceid: ['FaceID', 'WhatsAppFaceID'], motherboard: ['Motherboard', 'WhatsAppMotherboard'],
    screencolor: ['ScreenColor', 'WhatsAppScreenColor'], genuine: ['GenuinePart', 'WhatsAppGenuine']
  };

  function localizedService(service, lang) {
    const t = window.translations?.[lang] || {};
    const [prefix, whatsappKey] = translationKeys[String(service.type || '').toLowerCase()] || [];
    const suffix = lang === 'en' ? 'En' : 'Ms';
    const other = lang === 'en' ? 'Ms' : 'En';
    const text = value => typeof value === 'string' ? value.trim() : '';
    // Utamakan kandungan admin; guna kamus jika medan bahasa tersebut kosong.
    const title = text(service[`title${suffix}`]) || t[`${prefix}Title`] || text(service[`title${other}`]);
    const desc = text(service[`desc${suffix}`]) || t[`${prefix}Desc`] || text(service[`desc${other}`]);
    const whatsapp = text(service[`whatsapp${suffix}`])
      || (lang === 'ms' ? text(service.whatsapp) : '')
      || t[whatsappKey]
      || (lang === 'en' ? `Hi, I would like to ask about ${title}.` : `Hai, saya ingin bertanya tentang ${title}.`);
    return { title, desc, whatsapp };
  }

  const iconMap = {
    battery: 'fas fa-battery-full', camera: 'fas fa-camera', casing: 'fas fa-mobile-alt',
    charging: 'fas fa-plug', diagnostic: 'fas fa-search', speaker: 'fas fa-volume-up',
    power: 'fas fa-power-off', screen: 'fas fa-mobile', software: 'fas fa-code',
    tablet: 'fas fa-tablet-alt', water: 'fas fa-tint', button: 'fab fa-apple',
    backglass: 'fas fa-layer-group', watch: 'fas fa-clock', faceid: 'fas fa-user-circle',
    motherboard: 'fas fa-microchip', screencolor: 'fas fa-exclamation-triangle',
    genuine: 'fab fa-apple', default: 'fas fa-tools'
  };

  const colorMap = {
    battery: 'from-blue-600 to-blue-800 border-blue-700 hover:border-blue-400',
    camera: 'from-purple-600 to-purple-800 border-purple-700 hover:border-purple-400',
    casing: 'from-gray-600 to-gray-800 border-gray-700 hover:border-gray-400',
    charging: 'from-violet-600 to-violet-800 border-violet-700 hover:border-violet-400',
    diagnostic: 'from-red-600 to-red-800 border-red-700 hover:border-red-400',
    speaker: 'from-cyan-600 to-cyan-800 border-cyan-700 hover:border-cyan-400',
    power: 'from-orange-600 to-orange-800 border-orange-700 hover:border-orange-400',
    screen: 'from-indigo-600 to-indigo-800 border-indigo-700 hover:border-indigo-400',
    software: 'from-emerald-600 to-emerald-800 border-emerald-700 hover:border-emerald-400',
    tablet: 'from-rose-600 to-rose-800 border-rose-700 hover:border-rose-400',
    water: 'from-sky-600 to-sky-800 border-sky-700 hover:border-sky-400',
    button: 'from-pink-600 to-pink-800 border-pink-700 hover:border-pink-400',
    backglass: 'from-slate-600 to-slate-800 border-slate-700 hover:border-slate-400',
    watch: 'from-teal-600 to-teal-800 border-teal-700 hover:border-teal-400',
    faceid: 'from-fuchsia-600 to-fuchsia-800 border-fuchsia-700 hover:border-fuchsia-400',
    motherboard: 'from-amber-600 to-amber-800 border-amber-700 hover:border-amber-400',
    screencolor: 'from-lime-600 to-lime-800 border-lime-700 hover:border-lime-400',
    genuine: 'from-yellow-600 to-yellow-800 border-yellow-700 hover:border-yellow-400'
  };

  function getIconClass(type) {
    return iconMap[(type || '').toLowerCase()] || iconMap.default;
  }

  function getGradientClass(type) {
    return colorMap[(type || '').toLowerCase()] || 'from-blue-600 to-blue-800 border-blue-700 hover:border-blue-400';
  }

  function formatPrice(price) {
    if (price === null || price === undefined || price === '') return 'N/A';
    if (typeof price === 'number') return `RM ${price}`;
    return String(price);
  }

  function renderTags(service, lang) {
    const tags = [];
    const categories = (service.category || '').split(/\s+/).filter(Boolean);

    categories.forEach(cat => {
      if (cat === 'iphone') tags.push({ icon: 'fab fa-apple', bg: 'bg-gray-900' });
      if (cat === 'android') tags.push({ icon: 'fab fa-android', bg: 'bg-green-700' });
      if (cat === 'tablet') tags.push({ icon: 'fas fa-tablet-alt', bg: 'bg-purple-700' });
    });

    if (service.isOriginal) tags.push({ icon: 'fas fa-check-circle', bg: 'bg-amber-700', text: 'Original' });

    if (!tags.length) return '';

    return `<div class="flex flex-wrap gap-1 justify-end">${tags.map(t => `<span class="${t.bg} text-white px-2 py-1 rounded text-xs whitespace-nowrap"><i class="${t.icon}"></i>${t.text ? ' ' + t.text : ''}</span>`).join('')}</div>`;
  }

  function createServiceCard(service, index) {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'ms';
    const { title, desc, whatsapp } = localizedService(service, lang);
    const gradient = getGradientClass(service.type);
    const icon = getIconClass(service.type);
    const price = formatPrice(service.price);
    // Buang emoji daripada mesej CTA, termasuk mesej admin dan terjemahan.
    const cleanWhatsapp = whatsapp
      .replace(/(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*|\p{Emoji_Modifier})/gu, '')
      .trim();
    const whatsAppMsg = encodeURIComponent(cleanWhatsapp);
    const whatsappHref = `https://wa.me/60122626434?text=${whatsAppMsg}`;
    const whatsappId = `whatsapp-service-${index}`;
    
    // 🔥 FIX: Fallback kukuh untuk elak ralat 'window.translations is undefined'
    const t = (window.translations && (window.translations[lang] || window.translations.ms)) || { WhatsApp: 'WhatsApp' };

    const card = document.createElement('div');
    card.className = `service-card flex-shrink-0 w-80 bg-gradient-to-br ${gradient} rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-300 overflow-hidden border-2 snap-start`;
    card.dataset.serviceId = service.id;
    card.dataset.category = service.category || '';
    card.dataset.title = (title || '').toLowerCase();
    card.dataset.desc = (desc || '').toLowerCase();
    card.dataset.search = ['ms', 'en'].flatMap(language => {
      const content = localizedService(service, language);
      return [content.title, content.desc];
    }).concat(service.category || '', service.type || '',
      (service.category || '').includes('aksesori') ? 'accessories' : '').join(' ');
    card.innerHTML = `
      <div class="p-5">
        <div class="flex justify-between items-start mb-3">
          <div class="w-12 h-12 rounded-xl bg-black/20 flex items-center justify-center">
            <i class="${icon} text-white text-xl"></i>
          </div>
          <span class="bg-black/20 text-white px-3 py-1 rounded-full text-sm font-bold service-card-price"></span>
        </div>
        <h3 class="text-lg font-bold text-white mb-2 service-card-title"></h3>
        <p class="text-white/90 text-sm mb-4 service-card-desc"></p>
        <div class="flex items-center justify-between gap-2">
          <a href="${whatsappHref}" id="${whatsappId}" target="_blank" rel="noopener noreferrer"
             class="inline-flex items-center bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-full text-sm font-bold transition hover:scale-105">
            <i class="fab fa-whatsapp mr-2"></i> <span>${t.WhatsApp || 'WhatsApp'}</span>
          </a>
          ${renderTags(service, lang)}
        </div>
      </div>
    `;
    card.querySelector('.service-card-title').textContent = title;
    card.querySelector('.service-card-desc').textContent = desc;
    card.querySelector('.service-card-price').textContent = price;
    return card;
  }

  let openedTarget = '';
  function openNotificationCard() {
    const url = new URL(location.href);
    const id = url.searchParams.get('notificationTarget');
    if (url.searchParams.get('notificationType') !== 'service' || !id || openedTarget === id) return;
    if (!document.getElementById('services-tab')?.classList.contains('active')) return;
    const card = [...document.querySelectorAll('.service-card')].find(el => el.dataset.serviceId === id);
    if (!card) return;
    openedTarget = id;
    const search = document.getElementById('service-search');
    if (search) search.value = '';
    document.querySelector('.filter-btn[data-filter="all"]')?.click();
    card.tabIndex = -1;
    requestAnimationFrame(() => {
      card.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      card.focus({ preventScroll: true });
      card.animate([{ outline: '4px solid #f59e0b' }, { outline: '4px solid transparent' }], { duration: 2500 });
    });
  }
  window.addEventListener('store-notification-target', () => { openedTarget = ''; openNotificationCard(); });

  function renderServices(services) {
    initServiceFilters();
    const container = document.getElementById('serviceScrollContainer') || document.getElementById('cardsContainer');
    const counter = document.getElementById('visibleCount');
    
    if (!container) {
        console.error("❌ Waduh, container servis tiada di HTML!");
        return;
    }

    servicesCache = services || [];
    window.servicesCache = servicesCache;
    const scrollLeft = container.scrollLeft;
    container.innerHTML = '';

    const activeServices = servicesCache.filter(s => s.active !== false);

    activeServices.forEach((service, index) => {
      const card = createServiceCard(service, index);
      container.appendChild(card);
    });

    if (counter) counter.textContent = activeServices.length;

    if (typeof window.reapplyServiceFilter === 'function') {
      window.reapplyServiceFilter();
    }
    container.scrollLeft = scrollLeft;
    window.dispatchEvent(new Event('store-notification-cards-rendered'));
    openNotificationCard();
  }

  // Tukar bahasa daripada cache, bukan membuka langganan Firebase baharu.
  const languageObserver = new MutationObserver(() => {
    if (servicesStarted) renderServices(servicesCache);
  });
  languageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  function initDynamicServices() {
    if (servicesStarted) {
      renderServices(servicesCache);
      return;
    }
    servicesStarted = true;
    if (typeof window.startServicesListener === 'function') {
      window.startServicesListener((services) => {
        renderServices(services);
      });
    } else {
      window.getServicesFromFirebase().then(result => {
        if (result.success) renderServices(result.services);
      }).catch(err => console.error('Gagal muat servis:', err));
    }
  }

  window.initDynamicServices = initDynamicServices;
  window.servicesCache = servicesCache;
})();
