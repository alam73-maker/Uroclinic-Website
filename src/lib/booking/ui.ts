import { booking } from '../../i18n/ui';
import { getAttribution } from '../attribution';
import { h, fill } from '../dom';
import { publicApi, clinicWhatsApp } from './config';
import { addDays, cairoToDate, dateKey, fmt, fmtKey, fmtTime, today } from './time';
import { BookingError, type Location, type PublicApi, type Slot, type VisitType } from './types';
import { clinicFor } from '../../content/clinics';

const WINDOW_DAYS = 56;

export async function initBooking() {
  const found = document.querySelector<HTMLElement>('[data-booking]');
  if (!found) return;
  const root: HTMLElement = found;
  const lang = (root.dataset.lang === 'en' ? 'en' : 'ar') as 'ar' | 'en';
  const t = booking[lang];
  const q = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const panels = [...root.querySelectorAll<HTMLElement>('[data-panel]')];
  const tabs = [...root.querySelectorAll<HTMLElement>('[data-step-tab]')];
  const form = q<HTMLFormElement>('[data-form]');
  const errorEl = q('[data-error]');
  const submit = q<HTMLButtonElement>('[data-submit]');

  let apiRef: PublicApi | undefined;
  const getApi = async () => (apiRef ??= await publicApi());
  let locations: Location[] = [];
  let slots: Slot[] = [];
  let loc: Location | null = null;
  let day: string | null = null;
  let slot: Slot | null = null;
  let weekStart = today();

  const locName = (l: Location) => (lang === 'ar' ? l.name_ar : l.name_en);
  const known = (l: Location) => (l.online ? undefined : clinicFor(`${l.name_en} ${l.name_ar}`));
  const locAddr = (l: Location) => known(l)?.address[lang] ?? (lang === 'ar' ? l.address_ar : l.address_en);
  const locMap = (l: Location) => known(l)?.map ?? l.map_url;
  const slotsFor = (locationId: string) => slots.filter((s) => s.location_id === locationId);
  const daySlots = (k: string) => (loc ? slotsFor(loc.id).filter((s) => dateKey(s.starts_at) === k) : []);

  function go(n: number, focus = true) {
    panels.forEach((p, i) => (p.hidden = i !== n));
    tabs.forEach((tb, i) => {
      tb.classList.toggle('is-done', i < n);
      if (i === n) tb.setAttribute('aria-current', 'step');
      else tb.removeAttribute('aria-current');
    });
    const of = document.querySelector<HTMLElement>('[data-step-of]');
    const lbl = tabs[n]?.querySelector('.lbl')?.textContent;
    if (of && lbl) of.textContent = lbl;
    if (focus) {
      const head = panels[n].querySelector<HTMLElement>('h2');
      head?.focus({ preventScroll: true });
      const top = root.getBoundingClientRect().top + window.scrollY - 110;
      if (window.scrollY > top) window.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    summary();
  }

  function summary() {
    document.querySelector<HTMLElement>('[data-sum="location"]')!.textContent = loc ? locName(loc) : t.notChosen;
    document.querySelector<HTMLElement>('[data-sum="date"]')!.textContent = slot ? fmt(lang, slot.starts_at, { weekday: 'long', day: 'numeric', month: 'long' }) : day ? fmtKey(lang, day, { weekday: 'long', day: 'numeric', month: 'long' }) : t.notChosen;
    document.querySelector<HTMLElement>('[data-sum="time"]')!.textContent = slot ? `${fmtTime(lang, slot.starts_at)}${loc?.online ? '' : slot.tier === 'vip' ? ` · VIP · ${t.priceVip}` : ` · ${t.priceNormal}`}` : t.notChosen;
    document.querySelector<HTMLElement>('[data-sum="location"]')!.classList.toggle('is-set', !!loc);
    document.querySelector<HTMLElement>('[data-sum="date"]')!.classList.toggle('is-set', !!(slot || day));
    document.querySelector<HTMLElement>('[data-sum="time"]')!.classList.toggle('is-set', !!slot);
  }

  function renderLocations() {
    const list = q('[data-locations]');
    if (!locations.length) { fill(list, h('p', { class: 'hint' }, t.noAvailability)); return; }
    fill(list, locations.map((l) => {
      const next = slotsFor(l.id)[0];
      const addr = locAddr(l);
      const map = locMap(l);
      return h('div', { class: 'loc-wrap' }, h('button', { type: 'button', class: 'loc' + (l.online ? ' loc--intl' : '') + (loc?.id === l.id ? ' is-selected' : ''), 'aria-pressed': String(loc?.id === l.id), onclick: () => pickLocation(l) },
        h('span', { class: 'loc-name' }, locName(l)),
        addr ? h('span', { class: 'loc-addr' }, addr) : null,
        h('span', { class: 'loc-next' + (next ? '' : ' none') }, next ? `${t.nextAvailable}: ${fmt(lang, next.starts_at, { weekday: 'long', day: 'numeric', month: 'short' })} · ${fmtTime(lang, next.starts_at)}` : t.noAvailability),
      ), map ? h('a', { class: 'loc-map', href: map, target: '_blank', rel: 'noopener' }, t.openMap) : null);
    }));
  }

  function pickLocation(l: Location) {
    loc = l;
    slot = null;
    const first = slotsFor(l.id)[0];
    day = first ? dateKey(first.starts_at) : null;
    weekStart = day ? startOfWeek(day) : startOfWeek(today());
    renderLocations();
    renderDays();
    renderTimes();
    go(1);
  }

  function startOfWeek(k: string) {
    const base = today();
    const diff = Math.floor((Date.parse(k) - Date.parse(base)) / 864e5);
    return addDays(base, Math.max(0, Math.floor(diff / 7) * 7));
  }

  function renderDays() {
    const box = q('[data-days]');
    const end = addDays(weekStart, 6);
    q('[data-week-label]').textContent = `${fmtKey(lang, weekStart, { day: 'numeric', month: 'short' })} – ${fmtKey(lang, end, { day: 'numeric', month: 'short' })}`;
    q<HTMLButtonElement>('[data-week="-1"]').disabled = weekStart <= today();
    q<HTMLButtonElement>('[data-week="1"]').disabled = addDays(weekStart, 7) > addDays(today(), WINDOW_DAYS - 1);
    const items = [];
    for (let i = 0; i < 7; i++) {
      const k = addDays(weekStart, i);
      const n = daySlots(k).length;
      items.push(h('button', {
        type: 'button', class: 'day' + (k === day ? ' is-selected' : ''), disabled: n === 0, 'aria-pressed': String(k === day),
        'aria-label': `${fmtKey(lang, k, { weekday: 'long', day: 'numeric', month: 'long' })}${n ? '' : ' — ' + t.noSlotsDay}`,
        onclick: () => { day = k; slot = null; renderDays(); renderTimes(); summary(); },
      },
        h('span', { class: 'dow' }, fmtKey(lang, k, { weekday: 'short' })),
        h('span', { class: 'dnum' }, fmtKey(lang, k, { day: 'numeric' })),
        h('span', { class: 'mon' }, fmtKey(lang, k, { month: 'short' })),
        h('span', { class: 'avail', 'aria-hidden': 'true' }),
      ));
    }
    fill(box, items);
  }

  function renderTimes() {
    const box = q('[data-times]');
    if (!day) { fill(box, h('p', { class: 'hint' }, loc && !slotsFor(loc.id).length ? t.noAvailability : t.pickDayFirst)); return; }
    const list = daySlots(day);
    if (!list.length) { fill(box, h('p', { class: 'hint' }, t.noSlotsDay)); return; }
    const groups: [string, string, string, Slot[]][] = loc?.online
      ? [['online', t.onlineLabel, t.onlineNote, list]]
      : [['vip', t.vipBadge, '', []], ['normal', t.normalLabel, t.normalNote, []]];
    if (!loc?.online) list.forEach((s) => groups[s.tier === 'vip' ? 0 : 1][3].push(s));
    fill(box, groups.filter(([, , , g]) => g.length).map(([tier, label, note, g]) =>
      h('div', { class: `time-group tg-${tier}` },
        h('p', { class: 'time-label' }, tier === 'vip' ? h('span', { class: 'tier-badge' }, label) : label, tier === 'online' ? null : h('span', { class: 'tier-price' }, tier === 'vip' ? t.priceVip : t.priceNormal)),
        note ? h('p', { class: 'time-note' }, note) : null,
        h('div', { class: 'time-grid' }, g.map((s) => h('button', {
          type: 'button', class: 'time' + (slot?.id === s.id ? ' is-selected' : ''), 'aria-pressed': String(slot?.id === s.id),
          onclick: () => { slot = s; renderTimes(); summary(); go(2); setTimeout(() => form.querySelector<HTMLInputElement>('input[name="name"]')?.focus({ preventScroll: true }), 50); },
        }, fmtTime(lang, s.starts_at)))))));
  }

  function tierText(s: Slot) {
    if (loc?.online) return t.onlineLabel;
    return s.tier === 'vip' ? `${t.vipBadge} · ${t.feeLabel}: ${t.priceVip}` : `${t.tierNormal} · ${t.feeLabel}: ${t.priceNormal} · ${t.normalNote}`;
  }

  async function loadData() {
    const from = new Date().toISOString();
    const to = cairoToDate(addDays(today(), WINDOW_DAYS), 0).toISOString();
    const api = await getApi();
    [locations, slots] = await Promise.all([api.listLocations(), api.listOpenSlots(from, to)]);
    const now = Date.now() + 30 * 60e3;
    slots = slots.filter((s) => Date.parse(s.starts_at) > now);
  }

  function showError(code: string) {
    errorEl.textContent = (t.errors as Record<string, string>)[code] ?? t.errors.network;
    errorEl.hidden = false;
  }

  function ics(start: string, end: string, ref: string) {
    const z = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const place = loc ? [locName(loc), locAddr(loc)].filter(Boolean).join(' - ') : '';
    const esc = (s: string) => s.replace(/[\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Uroclinic//Booking//EN', 'BEGIN:VEVENT', `UID:${ref}@uroclinic`, `DTSTAMP:${z(new Date().toISOString())}`,
      `DTSTART:${z(start)}`, `DTEND:${z(end)}`, `SUMMARY:${esc(t.calTitle)}`, `LOCATION:${esc(place)}`, `DESCRIPTION:${esc(`${t.reference}: ${ref}`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    return URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
  }

  form.addEventListener('input', () => { errorEl.hidden = true; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorEl.hidden = true;
    const fd = new FormData(form);
    const name = String(fd.get('name') ?? '').trim();
    const phone = String(fd.get('phone') ?? '').trim();
    if (name.length < 2) { showError('invalid_name'); form.querySelector<HTMLInputElement>('[name="name"]')?.focus(); return; }
    if (!/^\+?[0-9\s-]{8,20}$/.test(phone)) { showError('invalid_phone'); form.querySelector<HTMLInputElement>('[name="phone"]')?.focus(); return; }
    if (!fd.get('consent')) { showError('consent_required'); return; }
    if (!slot) { go(1); return; }
    submit.disabled = true;
    submit.textContent = t.submitting;
    const a = getAttribution();
    try {
      const chosen = slot;
      const res = await (await getApi()).book({
        slot_id: chosen.id, name, phone, visit_type: (fd.get('visit_type') as VisitType) ?? 'first', lang, consent: true,
        how_heard: (fd.get('how_heard') as string) || null, ...a,
      });
      q('[data-ref]').textContent = res.ref;
      const placeEl = q('[data-place]');
      const pm = loc ? locMap(loc) : null;
      placeEl.hidden = !loc || !!loc.online;
      if (loc && !loc.online) fill(placeEl, h('span', {}, [locName(loc), locAddr(loc)].filter(Boolean).join(': ')), pm ? h('a', { href: pm, target: '_blank', rel: 'noopener' }, t.directions) : null);
      const tierEl = q('[data-tier-done]');
      tierEl.textContent = `${t.tierLabel}: ${tierText(chosen)}`;
      tierEl.classList.toggle('is-vip', chosen.tier === 'vip');
      window.dispatchEvent(new CustomEvent('uc:booked', { detail: { ref: res.ref, tier: chosen.tier, online: !!loc?.online, clinic: loc?.name_en } }));
      const icsLink = q<HTMLAnchorElement>('[data-ics]');
      icsLink.href = ics(chosen.starts_at, chosen.ends_at, res.ref);
      const wa = q<HTMLAnchorElement>('[data-wa]');
      if (clinicWhatsApp) {
        const when = `${fmt(lang, chosen.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })} ${fmtTime(lang, chosen.starts_at)}`;
        const msg = lang === 'ar' ? `مرحبًا، حجزت موعدًا عبر الموقع. رقم الحجز: ${res.ref} — ${loc ? locName(loc) : ''} — ${when}` : `Hello, I booked online. Reference: ${res.ref} — ${loc ? locName(loc) : ''} — ${when}`;
        wa.href = `https://wa.me/${clinicWhatsApp}?text=${encodeURIComponent(msg)}`;
        wa.hidden = false;
      }
      slots = slots.filter((s) => s.id !== chosen.id);
      go(3);
    } catch (err) {
      const code = err instanceof BookingError ? err.code : 'network';
      if (code === 'slot_unavailable') {
        slots = slots.filter((s) => s.id !== slot?.id);
        slot = null;
        try { await loadData(); } catch {}
        renderLocations(); renderDays(); renderTimes();
        go(1);
        const box = q('[data-times]');
        box.prepend(h('p', { class: 'form-error', role: 'alert' }, t.errors.slot_unavailable));
      } else {
        showError(code);
      }
    } finally {
      submit.disabled = false;
      submit.textContent = t.submit;
    }
  });

  root.querySelectorAll<HTMLButtonElement>('[data-back]').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.back))));
  root.querySelectorAll<HTMLButtonElement>('[data-week]').forEach((b) => b.addEventListener('click', () => {
    weekStart = addDays(weekStart, Number(b.dataset.week) * 7);
    if (weekStart < today()) weekStart = today();
    renderDays();
  }));
  q('[data-restart]').addEventListener('click', () => {
    form.reset();
    slot = null; day = null; loc = locations.length === 1 ? locations[0] : null;
    renderLocations();
    if (loc) pickLocation(loc); else go(0);
  });

  async function start() {
    fill(q('[data-locations]'), h('p', { class: 'loading' }, t.loading));
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if ((await getApi()).demo) q('[data-demo]').hidden = false;
        await loadData();
        renderLocations();
        const fb = document.querySelector<HTMLElement>('[data-intl-fallback]');
        if (fb) fb.hidden = locations.some((l) => l.online);
        summary();
        const want = new URLSearchParams(location.search).get('type') === 'online' ? locations.find((l) => l.online) : null;
        if (want) pickLocation(want);
        else if (locations.length === 1) pickLocation(locations[0]);
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
    fill(q('[data-locations]'),
      h('p', { class: 'form-error', role: 'alert' }, t.errors.load),
      h('button', { type: 'button', class: 'btn', onclick: () => void start() }, t.retry));
  }

  void start();
}
