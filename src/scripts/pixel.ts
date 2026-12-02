type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; loaded: boolean; version: string; push: unknown };

const ID = (import.meta.env.PUBLIC_META_PIXEL_ID as string | undefined) || '1142273998704040';

declare global { interface Window { fbq?: Fbq; _fbq?: Fbq } }

function init() {
  if (!ID || window.fbq) return;
  const f = function (...args: unknown[]) { f.callMethod ? f.callMethod(...args) : f.queue.push(args); } as Fbq;
  f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
  window.fbq = f; window._fbq = f;
  const s = document.createElement('script');
  s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(s);
  f('init', ID);
  f('track', 'PageView');
}

function track(event: string, params: Record<string, unknown> = {}, eventID?: string) {
  if (!window.fbq) return;
  eventID ? window.fbq('track', event, params, { eventID }) : window.fbq('track', event, params);
}

init();

if (ID) {
  const path = location.pathname.replace(/^\/en/, '') || '/';
  const lang = document.documentElement.lang || 'ar';
  const page = path.split('/').filter(Boolean)[0] || 'home';
  if (['about', 'research', 'patient-stories', 'treatments', 'videos', 'clinic'].includes(page)) {
    track('ViewContent', { content_name: page, content_category: 'clinic_page', lang });
  }
  if (page === 'appointments') track('FindLocation', { content_name: 'booking', lang });

  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    const href = a.getAttribute('href') || '1142273998704040';
    if (href.startsWith('tel:')) track('Contact', { method: 'phone', page });
    else if (/wa\.me|whatsapp/i.test(href)) track('Contact', { method: 'whatsapp', page });
    else if (/\/appointments\/?(\?|$)/.test(href) && !location.pathname.includes('appointments')) track('Lead', { content_name: 'book_button', page, online: href.includes('type=online') });
  }, { capture: true, passive: true });

  window.addEventListener('uc:booked', (e) => {
    const d = (e as CustomEvent).detail || {};
    track('Schedule', { content_name: d.online ? 'online_consultation' : 'clinic_visit', appointment_type: d.tier || 'normal', clinic: d.clinic || '' }, d.ref);
  });
}

export {};
