// Microsoft Clarity (heatmaps + session recordings). Loaded as a bundled script so the CSP needs no 'unsafe-inline'.
type Clarity = ((...args: unknown[]) => void) & { q?: unknown[] };

const ID = (import.meta.env.PUBLIC_CLARITY_ID as string | undefined) || 'zoc7bb3ckq';

declare global { interface Window { clarity?: Clarity } }

// Never record the admin dashboard (patient booking data).
if (ID && !/\/admin(\/|$)/.test(location.pathname) && !window.clarity) {
  const c = function (...args: unknown[]) { (c.q = c.q || []).push(args); } as Clarity;
  window.clarity = c;
  const s = document.createElement('script');
  s.async = true; s.src = 'https://www.clarity.ms/tag/' + ID;
  document.head.appendChild(s);
}

export {};
