/* SAKURAI: explicit analytics preferences, plus first-party measurement on the
 * domestic notice-enabled LP after a positive same-origin region check.
 * GA4 enhanced measurement and Google signals must also be disabled in its UI.
 * This module never reads form values, FormData, link text, or document.title.
 */
(() => {
  'use strict';
  if (window.sakuraiAnalytics) return;

  const ORIGIN = 'https://lp.sakuraigr.co.jp';
  const KEY = 'sakurai.analytics-consent.v1';
  // The published Navi removes unknown formats and expired records from KEY.
  const STOP_KEY = 'sakurai.lp.analytics-stop.v1';
  const LAYER = 'sakuraiAnalyticsDataLayer';
  const TTL = 180 * 24 * 60 * 60 * 1000;
  const script = document.currentScript;
  const id = script && script.getAttribute('data-measurement-id');
  const validId = typeof id === 'string' && /^G-[A-Z0-9]{6,20}$/.test(id);
  const disableKey = validId ? `ga-disable-${id}` : null;
  const preexistingOptOut = disableKey && window[disableKey] === true;
  const privacyOptOut = () => preexistingOptOut || navigator.globalPrivacyControl === true
    || [navigator.doNotTrack, navigator.msDoNotTrack, window.doNotTrack].some(value => value === '1' || value === 'yes');
  const productionHost = window.location.protocol === 'https:' && window.location.hostname === 'lp.sakuraigr.co.jp' && !window.location.port;
  const denied = { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', functionality_storage: 'denied', personalization_storage: 'denied', security_storage: 'denied' };
  const granted = { ...denied, analytics_storage: 'granted' };
  const allowedEvents = new Set([
    'page_view', 'consultation_cta_view', 'consultation_cta_click',
    'consultation_lp_arrival', 'phone_click', 'consultation_form_view', 'consultation_form_start',
    'consultation_submit_success', 'consultation_submit_failure', 'generate_lead', 'lp_section_view'
  ]);
  const sectionIds = new Set(['area', 'contact', 'concerns', 'law', 'reason', 'cost', 'analysis-fees', 'removal', 'works', 'materials', 'buildings', 'subsidy', 'flow', 'faq']);
  const referrerHosts = new Set([
    'lp.sakuraigr.co.jp', 'sakuraigr.co.jp', 'www.sakuraigr.co.jp',
    'google.co.jp', 'www.google.co.jp', 'google.com', 'www.google.com',
    'search.yahoo.co.jp', 'yahoo.co.jp', 'www.yahoo.co.jp', 'bing.com', 'www.bing.com',
    'duckduckgo.com'
  ]);
  const privacyOptions = {
    allow_google_signals: false, allow_ad_personalization_signals: false,
    allow_user_provided_data_signals: false, ads_data_redaction: true,
    url_passthrough: false, send_page_view: false
  };
  const locations = new Set([
    'article-early', 'article-follow-desktop', 'article-follow-floating',
    'article-end', 'footer', 'prefecture', 'prefecture-early', 'municipality', 'check-result',
    'page-end', 'sticky', 'header', 'hero', 'law', 'checkpoint', 'reason',
    'process', 'cost', 'works', 'buildings', 'faq', 'contact', 'other'
  ]);
  const variants = new Set([
    'survey', 'cost', 'procedure', 'construction', 'contractor', 'local',
    'default', 'check', 'general'
  ]);
  const pageTypes = new Set(['lp', 'home', 'column', 'category', 'article', 'area', 'prefecture', 'municipality', 'faq', 'check', 'other']);
  let consent = { status: 'unknown', expiresAt: 0 };
  let domestic = false;
  let preferenceRevision = 0;
  let expiryTimer = null;
  let tagStarted = false;
  let tagLoaded = false;
  let configured = false;
  let failed = false;
  let pageViewSent = false;
  let formViewSent = false;
  let formObserver = null;
  let formStarted = false;
  let pendingSubmit = false;
  let lpArrivalSent = false;
  let page = null;
  let canonicalPath = '';
  let landingContext = null;
  const viewedCtas = new WeakSet();
  let ctaObserver = null;
  let contactCtas = [];
  if (disableKey) window[disableKey] = true;

  const safely = (fn) => (...args) => { try { return fn(...args); } catch (_) { return false; } };
  const safeSlug = (value) => typeof value === 'string'
    && /^[a-z0-9][a-z0-9-]{0,95}$/.test(value)
    ? value
    : '';
  const classifyPath = (pathname) => {
    if (pathname === '/') return { page_type: 'lp', content_slug: 'lp' };
    const segments = pathname.split('/').filter(Boolean);
    if (segments[0] !== 'asbestos') return { page_type: 'other', content_slug: 'other' };
    if (segments[1] === 'column' && segments[2] === 'category') {
      return { page_type: 'category', content_slug: safeSlug(`category-${segments[3] || 'index'}`) || 'category' };
    }
    if (segments[1] === 'column' && segments[2] === 'ranking') {
      return { page_type: 'column', content_slug: 'ranking' };
    }
    if (segments[1] === 'column' && segments[2]) {
      return { page_type: 'article', content_slug: safeSlug(segments[2]) || 'article' };
    }
    if (segments[1] === 'column') return { page_type: 'column', content_slug: 'column' };
    if (segments[1] === 'area' && segments[3]) {
      return { page_type: 'municipality', content_slug: safeSlug(`area-${segments[2]}-${segments[3]}`) || 'area' };
    }
    if (segments[1] === 'area' && segments[2]) {
      return { page_type: 'prefecture', content_slug: safeSlug(`area-${segments[2]}`) || 'area' };
    }
    if (segments[1] === 'area') return { page_type: 'area', content_slug: 'area' };
    if (segments[1] === 'check') return { page_type: 'check', content_slug: 'check' };
    if (segments[1] === 'faq') return { page_type: 'faq', content_slug: 'faq' };
    return { page_type: 'home', content_slug: 'home' };
  };
  const sanitizeEventDimensions = (dimensions = {}) => {
    const safe = {};
    if (locations.has(dimensions.cta_location)) safe.cta_location = dimensions.cta_location.replace(/-/g, '_');
    if (variants.has(dimensions.cta_variant)) safe.cta_variant = dimensions.cta_variant;
    if (variants.has(dimensions.cta_intent)) safe.cta_intent = dimensions.cta_intent;
    if (pageTypes.has(dimensions.source_page_type)) safe.source_page_type = dimensions.source_page_type;
    if (sectionIds.has(dimensions.section_id)) {
      safe.section_id = dimensions.section_id;
      safe.content_group = dimensions.section_id;
    }
    return safe;
  };
  const readConsent = () => {
    const unknown = { status: 'unknown', expiresAt: 0 };
    const stopped = { status: 'denied', expiresAt: 0 };
    let stoppedAt = null;
    try {
      const savedStop = window.localStorage.getItem(STOP_KEY);
      if (savedStop !== null) {
        stoppedAt = Number(savedStop);
        if (!Number.isSafeInteger(stoppedAt) || stoppedAt <= 0) return stopped;
      }
      const raw = window.localStorage.getItem(KEY);
      if (!raw) return stoppedAt !== null ? stopped : unknown;
      const value = JSON.parse(raw);
      const now = Date.now();
      if (value?.version === 1 && Number.isFinite(value.updatedAt) && value.updatedAt <= now) {
        const timed = Number.isFinite(value.expiresAt) && value.expiresAt > value.updatedAt
          && value.expiresAt - value.updatedAt <= TTL;
        if (value.status === 'denied' && (value.expiresAt === null || timed)) {
          // Preserve an observed Navi refusal, including after Navi expires KEY.
          if (stoppedAt === null || value.updatedAt > stoppedAt) {
            try { window.localStorage.setItem(STOP_KEY, String(value.updatedAt)); } catch (_) {}
          }
          return stopped;
        }
        if (value.status === 'granted' && timed) {
          if (stoppedAt !== null) {
            if (stoppedAt >= value.updatedAt) return stopped;
            // A later explicit choice on Navi supersedes an earlier LP refusal.
            window.localStorage.removeItem(STOP_KEY);
          }
          return value.expiresAt > now ? { status: 'granted', expiresAt: value.expiresAt } : unknown;
        }
      }
    } catch (_) {}
    // Unreadable preferences must never silently start domestic measurement.
    return stoppedAt !== null ? stopped : { ...unknown, unreadable: true };
  };
  const canRememberStop = () => {
    const probe = KEY + '.probe';
    try {
      window.localStorage.setItem(probe, '1');
      const writable = window.localStorage.getItem(probe) === '1';
      window.localStorage.removeItem(probe);
      return writable;
    } catch (_) { return false; }
  };
  const clearCookies = () => {
    if (!validId) return;
    // Never enumerate cookie values or delete cookies belonging to other tools.
    for (const name of ['sakurai_ga', `sakurai_ga_${id.slice(2)}`, 'sakurailp_ga', `sakurailp_ga_${id.slice(2)}`]) {
      for (const domain of ['', '; Domain=lp.sakuraigr.co.jp', '; Domain=.lp.sakuraigr.co.jp']) {
        try { document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax; Secure${domain}`; } catch (_) {}
      }
    }
  };
  const command = function () {
    const layer = window[LAYER];
    if (!layer || typeof layer.push !== 'function') throw new Error('Analytics queue unavailable');
    layer.push(arguments);
  };
  const notifyConsent = () => {
    try { document.dispatchEvent(new CustomEvent('sakurai:analytics-consent', { detail: { status: consent.status } })); } catch (_) {}
  };
  const stop = () => {
    domestic = false;
    if (disableKey) window[disableKey] = true;
    pendingSubmit = false;
    // The disable switch is set before the consent command, including when the
    // vendor script is already present. An already-sent request cannot be undone.
    if (tagStarted) {
      try {
        command('consent', 'update', { ...denied });
      } catch (_) {}
    }
    clearCookies();
  };
  const expire = () => {
    if (consent.status === 'granted' && consent.expiresAt <= Date.now()) {
      consent = { status: 'unknown', expiresAt: 0 };
      stop();
      notifyConsent();
    }
  };
  const scheduleExpiry = () => {
    if (expiryTimer !== null) window.clearTimeout(expiryTimer);
    expiryTimer = null;
    if (consent.status !== 'granted') return;
    expiryTimer = window.setTimeout(safely(() => {
      expire();
      scheduleExpiry();
    }), Math.min(Math.max(consent.expiresAt - Date.now(), 1), 2147483647));
  };
  const eligible = () => productionHost && !!page && validId && !privacyOptOut()
    && (consent.status === 'granted' || (domestic && consent.status === 'unknown'));
  const canSend = () => {
    expire();
    return eligible() && tagLoaded && configured && !failed && window[disableKey] === false;
  };
  const honorStoredStop = () => {
    // A write in another tab is visible before the corresponding storage event.
    const stored = readConsent();
    if (stored.status !== 'denied' && !(domestic && stored.unreadable)) return false;
    preferenceRevision++;
    consent = stored;
    stop();
    notifyConsent();
    return true;
  };
  const send = (eventName, dimensions = {}) => {
    if (!allowedEvents.has(eventName) || !canSend() || honorStoredStop()) return false;
    try {
      const params = { ...page, ...sanitizeEventDimensions(dimensions), send_to: id };
      command('event', eventName, params);
      return true;
    } catch (_) {
      failed = true;
      stop();
      return false;
    }
  };
  const activate = () => {
    expire();
    if (!eligible() || failed || !tagLoaded) return;
    if (honorStoredStop()) return;
    window[disableKey] = false;
    try {
      command('set', { ...page, ...privacyOptions });
      // Tag storage policy and a visitor's explicit choice are distinct. Both
      // eligible modes permit only analytics storage; only setConsent records a choice.
      command('consent', 'update', { ...granted });
      if (!configured) {
        command('config', id, {
          ...page,
          ...privacyOptions,
          cookie_domain: 'none',
          cookie_path: '/',
          // Navi clears its own cookies whenever explicit consent is absent.
          cookie_prefix: domestic ? 'sakurailp' : 'sakurai',
          cookie_expires: consent.status === 'granted' ? Math.max(1, Math.floor((consent.expiresAt - Date.now()) / 1000)) : TTL / 1000,
          cookie_update: false,
          cookie_flags: 'SameSite=Lax;Secure'
        });
        configured = true;
      }
      if (!pageViewSent) pageViewSent = send('page_view');
      if (landingContext && !lpArrivalSent) {
        lpArrivalSent = send('consultation_lp_arrival', landingContext);
      }
      scanVisibleCtas();
      scanVisibleForm();
      scanSections();
    } catch (_) { failed = true; stop(); }
    notifyConsent();
  };
  const start = () => {
    if (!eligible() || failed) return;
    if (tagStarted) { if (tagLoaded) activate(); return; }
    // Do not attach to another tag's layer or overwrite a pre-existing queue.
    if (window[LAYER]) { failed = true; return; }
    try {
      window[LAYER] = [];
      command('consent', 'default', { ...denied });
      command('set', { ...page, ...privacyOptions });
      command('js', new Date());
      const tag = document.createElement('script');
      tag.async = true;
      tag.referrerPolicy = 'no-referrer';
      tag.src = `https://www.googletagmanager.com/gtag/js?id=${id}&l=${LAYER}`;
      tag.onload = safely(() => { tagLoaded = true; activate(); });
      tag.onerror = safely(() => { failed = true; stop(); notifyConsent(); });
      tagStarted = true;
      document.head.appendChild(tag);
    } catch (_) { failed = true; stop(); }
  };
  const setConsent = safely((status) => {
    if (status !== 'granted' && status !== 'denied') return false;
    if (status === 'granted' && privacyOptOut()) return false;
    expire();
    const updatedAt = Date.now();
    preferenceRevision++;
    domestic = false;
    consent = { status, expiresAt: status === 'granted' ? updatedAt + TTL : 0 };
    if (status === 'denied') {
      try { window.localStorage.setItem(STOP_KEY, String(updatedAt)); } catch (_) {}
    }
    try {
      // Navi v1 understands only a finite 180-day record, including for refusals.
      window.localStorage.setItem(KEY, JSON.stringify({ version: 1, status, updatedAt, expiresAt: updatedAt + TTL }));
      if (status === 'granted') window.localStorage.removeItem(STOP_KEY);
    } catch (_) {}
    if (status === 'denied') stop(); else start();
    scheduleExpiry();
    notifyConsent();
    return true;
  });

  // Accept only the published site's self-canonical static path. There is no
  // fallback to location.href, which could contain an email or search query.
  try {
    const canonicalNode = document.querySelector('link[rel="canonical"]');
    const canonical = new URL(canonicalNode.getAttribute('href'));
    const actual = window.location;
    const normalizedPath = actual.pathname.endsWith('/') ? actual.pathname : `${actual.pathname}/`;
    if (canonical.origin === ORIGIN && !canonical.username && !canonical.password && !canonical.search && !canonical.hash
      && /^\/(?:[a-z0-9-]+\/)*$/i.test(canonical.pathname) && canonical.pathname === normalizedPath) {
      canonicalPath = canonical.pathname;
      const pageInfo = classifyPath(canonicalPath);
      let referrer = '';
      try {
        const ref = new URL(document.referrer);
        if (ref.protocol === 'https:' && !ref.port && referrerHosts.has(ref.hostname)) referrer = ref.origin;
      } catch (_) {}
      page = {
        page_location: `${ORIGIN}${canonical.pathname}`,
        page_referrer: referrer,
        page_title: 'SAKURAI',
        ...pageInfo
      };
      if (pageInfo.page_type === 'lp') {
        const params = new URLSearchParams(actual.search);
        const source = params.get('utm_source');
        const medium = params.get('utm_medium');
        if (params.getAll('utm_source').length === 1 && params.getAll('utm_medium').length === 1
          && ((source === 'google' && medium === 'business_profile') || (source === 'line' && medium === 'share'))) {
          page.campaign_source = source;
          page.campaign_medium = medium;
        }
      }
    }
  } catch (_) {}

  const sourceForPath = (value) => {
    if (typeof value !== 'string' || !/^\/asbestos\/(?:[a-z0-9-]+\/)*$/i.test(value)) return null;
    const segments = value.split('/').filter(Boolean);
    if (segments[0] !== 'asbestos' || segments.length > 4) return null;
    if (segments.length === 1) return { pageType: 'home', content: 'home' };
    if (segments[1] === 'column') {
      if (segments.length === 2) return { pageType: 'column', content: 'column' };
      if (segments[2] === 'category' && segments.length === 4) {
        return { pageType: 'category', content: safeSlug(`category-${segments[3]}`) };
      }
      if (segments.length === 3 && segments[2] === 'ranking') {
        return { pageType: 'column', content: 'ranking' };
      }
      if (segments.length === 3) return { pageType: 'article', content: safeSlug(segments[2]) };
      return null;
    }
    if (segments[1] === 'area') {
      if (segments.length === 2) return { pageType: 'area', content: 'area' };
      if (segments.length === 3) return { pageType: 'prefecture', content: safeSlug(`area-${segments[2]}`) };
      if (segments.length === 4) return { pageType: 'municipality', content: safeSlug(`area-${segments[2]}-${segments[3]}`) };
      return null;
    }
    if (segments.length === 2 && ['faq', 'check'].includes(segments[1])) {
      return { pageType: segments[1], content: segments[1] };
    }
    return null;
  };
  const validatedLandingContext = (value) => {
    if (!value || value.src !== 'asbestos_navi') return null;
    const content = safeSlug(value.content);
    const source = sourceForPath(value.sourcePath);
    if (!content || !variants.has(value.intent) || !locations.has(value.cta)
      || !source || source.content !== content) return null;
    return {
      cta_location: value.cta,
      cta_variant: value.intent,
      cta_intent: value.intent,
      source_page_type: source.pageType
    };
  };
  const readLandingContext = () => {
    if (canonicalPath !== '/') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = validatedLandingContext({
        src: params.get('src'),
        content: params.get('content'),
        intent: params.get('intent'),
        cta: params.get('cta'),
        sourcePath: params.get('path')
      });
      if (fromQuery) return fromQuery;
    } catch (_) {}
    try {
      // Service links from the guide do not all carry CTA parameters. A current
      // same-origin referrer can establish the page type, never its raw URL.
      const ref = new URL(document.referrer);
      const source = ref.origin === ORIGIN && !ref.username && !ref.password && sourceForPath(ref.pathname);
      return source ? { source_page_type: source.pageType } : null;
    } catch (_) {
      return null;
    }
  };
  landingContext = readLandingContext();

  window.sakuraiAnalytics = Object.freeze({
    version: 1,
    setConsent,
    isConfigured: () => !!page && validId,
    getConsent: safely(() => { expire(); return consent.status; })
  });

  const locationFor = (anchor) => {
    const declared = anchor.getAttribute('data-cta-location');
    if (locations.has(declared)) return declared;
    for (const [selector, name] of [
      ['.fixed-cta', 'sticky'], ['.site-header', 'header'], ['.site-footer', 'footer'],
      ['.hero', 'hero'], ['.law-section', 'law'], ['.problem-section', 'checkpoint'],
      ['#reason', 'reason'], ['#flow', 'process'], ['#cost', 'cost'],
      ['#works', 'works'], ['#faq', 'faq'], ['#contact', 'contact']
    ]) { if (anchor.closest(selector)) return name; }
    return 'other';
  };
  const variantFor = (anchor) => {
    const declared = anchor.closest('[data-cta-variant]')?.getAttribute('data-cta-variant');
    if (variants.has(declared)) return declared;
    if (page?.page_type === 'prefecture' || page?.page_type === 'municipality') return 'local';
    if (page?.page_type === 'check') return 'check';
    return 'general';
  };
  const ctaDimensionsFor = (anchor) => {
    const variant = variantFor(anchor);
    return {
      cta_location: locationFor(anchor),
      cta_variant: variant,
      cta_intent: variant
    };
  };
  const isContactDestination = (anchor) => {
    try {
      const url = new URL(anchor.getAttribute('href') || '', window.location.href);
      return url.origin === ORIGIN && url.pathname === '/' && url.hash === '#contact';
    } catch (_) {
      return false;
    }
  };
  const contactForm = document.querySelector('form.contact-form');
  const sections = page?.page_type === 'lp' ? [...sectionIds].map(id => document.getElementById(id)).filter(Boolean) : [];
  const viewedSections = new Set();
  // Observe entry into the viewport, including sections taller than the screen.
  // Re-read their current geometry when consent changes or a tab becomes visible.
  const scanSections = () => {
    if (!sections.length || document.hidden || !canSend()) return;
    for (const section of sections) {
      if (viewedSections.has(section.id)) continue;
      const box = section.getBoundingClientRect();
      if (box.width > 0 && box.height > 0 && box.top < window.innerHeight && box.bottom > 0
        && box.left < window.innerWidth && box.right > 0 && send('lp_section_view', { section_id: section.id })) {
        viewedSections.add(section.id);
        sectionObserver?.unobserve(section);
      }
    }
  };
  let sectionObserver = null;
  const scanVisibleForm = () => {
    if (!contactForm || formViewSent || document.hidden || !canSend()) return;
    const rect = contactForm.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < window.innerWidth
      && rect.bottom > 0 && rect.top < window.innerHeight) {
      formViewSent = send('consultation_form_view', landingContext || {});
      if (formViewSent) formObserver?.disconnect();
    }
  };
  const scanVisibleCtas = () => {
    if (!canSend()) return;
    contactCtas.forEach((anchor) => {
      if (viewedCtas.has(anchor)) return;
      const rect = anchor.getBoundingClientRect();
      const visible = rect.width > 0 && rect.height > 0
        && rect.bottom > 0 && rect.right > 0
        && rect.top < window.innerHeight && rect.left < window.innerWidth;
      if (visible && send('consultation_cta_view', ctaDimensionsFor(anchor))) {
        viewedCtas.add(anchor);
        ctaObserver?.unobserve(anchor);
      }
    });
  };
  contactCtas = [...document.querySelectorAll('a[href]')].filter(isContactDestination);
  if ('IntersectionObserver' in window) {
    if (sections.length) {
      sectionObserver = new IntersectionObserver(scanSections, { threshold: [0, 0.001] });
      sections.forEach(section => sectionObserver.observe(section));
    }
    if (contactForm) {
      formObserver = new IntersectionObserver(scanVisibleForm);
      formObserver.observe(contactForm);
    }
    ctaObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const anchor = entry.target;
        if (!entry.isIntersecting || viewedCtas.has(anchor)) return;
        if (send('consultation_cta_view', ctaDimensionsFor(anchor))) {
          viewedCtas.add(anchor);
          ctaObserver.unobserve(anchor);
        }
      });
    }, { threshold: 0.35 });
    contactCtas.forEach((anchor) => ctaObserver.observe(anchor));
  } else if (sections.length) {
    window.addEventListener('scroll', scanSections, { passive: true });
  }
  document.addEventListener('click', safely((event) => {
    if (!event.isTrusted || !canSend()) return;
    const anchor = event.target && event.target.closest && event.target.closest('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (typeof href !== 'string') return;
    if (href.startsWith('tel:')) send('phone_click', { ...landingContext, cta_location: locationFor(anchor) });
    else if (isContactDestination(anchor)) send('consultation_cta_click', ctaDimensionsFor(anchor));
  }), { capture: true, passive: true });

  const isContactForm = (node) => !!node && typeof node.matches === 'function' && node.matches('form.contact-form');
  const onInput = safely((event) => {
    if (!event.isTrusted || formStarted || !canSend()) return;
    const target = event.target;
    if (!target || !['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
    if (target.getAttribute('type') === 'hidden') return;
    if (target.closest && isContactForm(target.closest('form.contact-form'))) {
      formStarted = send('consultation_form_start', landingContext || {});
    }
  });
  document.addEventListener('input', onInput, { capture: true, passive: true });
  document.addEventListener('change', onInput, { capture: true, passive: true });
  document.addEventListener('submit', safely((event) => {
    if (isContactForm(event.target)) pendingSubmit = !!event.isTrusted && canSend();
  }), { capture: true, passive: true });
  document.addEventListener('sakurai:consultation-result', safely((event) => {
    if (!pendingSubmit || !isContactForm(event.target) || !canSend()) return;
    const status = event.detail && event.detail.status;
    if (status !== 'success' && status !== 'failure') return;
    pendingSubmit = false;
    const dimensions = landingContext || {};
    send(`consultation_submit_${status}`, dimensions);
    if (status === 'success') send('generate_lead', dimensions);
  }));
  window.addEventListener('storage', safely((event) => {
    if (event.key !== KEY && event.key !== STOP_KEY && event.key !== null) return;
    preferenceRevision++;
    domestic = false;
    consent = readConsent();
    if (consent.status === 'granted' && !privacyOptOut()) start(); else stop();
    scheduleExpiry();
    notifyConsent();
  }));
  document.addEventListener('visibilitychange', safely(() => { expire(); scanVisibleForm(); scanSections(); }));

  const checkDomestic = async () => {
    if (!productionHost || !validId || page?.page_type !== 'lp' || canonicalPath !== '/'
      || !document.querySelector('[data-analytics-policy="jp-notice"]') || privacyOptOut()
      || consent.status !== 'unknown' || consent.unreadable || typeof AbortController !== 'function') return;
    const revision = preferenceRevision;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch('/analytics/region', {
        method: 'GET', mode: 'same-origin', credentials: 'omit', cache: 'no-store',
        redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal
      });
      if (!response.ok || response.redirected) return;
      const result = await response.json();
      const latest = readConsent();
      if (result?.domestic !== true || revision !== preferenceRevision || consent.status !== 'unknown'
        || latest.status !== 'unknown' || latest.unreadable || privacyOptOut() || !canRememberStop()) return;
      domestic = true;
      start();
      notifyConsent();
    } catch (_) { /* Unconfirmed region leaves the tag off. */ }
    finally { window.clearTimeout(timeout); }
  };

  consent = readConsent();
  if (consent.status === 'granted' && !privacyOptOut()) start();
  else {
    if (consent.status === 'denied' || privacyOptOut()) stop();
    checkDomestic();
  }
  scheduleExpiry();

  // This voluntary setting is separate from the enquiry form and its privacy checkbox.
  const settings = document.querySelector('.analytics-settings');
  if (settings && productionHost && page && validId) {
    const status = settings.querySelector('[data-analytics-status]');
    const buttons = settings.querySelectorAll('button[data-analytics-choice]');
    const showChoice = () => {
      const blocked = privacyOptOut();
      if (blocked) status.textContent = 'ブラウザのプライバシー設定により、アクセス解析を停止しています。';
      else if (consent.status === 'denied') status.textContent = '現在、アクセス解析は停止中です。';
      else if (canSend()) status.textContent = domestic
        ? '国内向けの設定により、解析用Cookieでアクセスを計測しています。'
        : 'ご自身の設定により、アクセス解析を行っています。';
      else status.textContent = '現在、アクセス解析は開始していません。';
      buttons.forEach(button => { button.disabled = blocked && button.dataset.analyticsChoice === 'granted'; });
    };
    buttons.forEach(button => {
      button.addEventListener('click', () => setConsent(button.dataset.analyticsChoice));
    });
    document.addEventListener('sakurai:analytics-consent', showChoice);
    showChoice();
  }
})();
