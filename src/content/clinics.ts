export const clinics = [
  {
    key: 'heliopolis',
    match: /heliopolis|مصر الجديدة/i,
    name: { ar: 'عيادة مصر الجديدة', en: 'Heliopolis Clinic' },
    address: { ar: '51 شارع عثمان بن عفان، ميدان الإسماعيلية، مصر الجديدة، القاهرة', en: '51 Osman Ibn Affan St, Ismailia Square, Heliopolis, Cairo' },
    hours: { ar: 'الأحد 2 – 6 مساءً · الأربعاء 12 – 4 عصرًا', en: 'Sun 2–6 pm · Wed 12–4 pm' },
    map: 'https://maps.app.goo.gl/WnpPVxRtMMJXHEvo6',
  },
  {
    key: 'new-cairo',
    match: /new cairo|tagamo|التجمع|القاهرة الجديدة/i,
    name: { ar: 'عيادة التجمع الخامس', en: 'New Cairo Clinic' },
    address: { ar: 'التجمع الخامس، مبنى ميديكال بارك بريمير خلف مستشفى القوات الجوية، عيادة رقم 121 (Cure Clinic)', en: '5th Settlement, Medical Park Premiere Bldg, behind Air Force Hospital, Clinic No. 121 (Cure Clinic)' },
    hours: { ar: 'الثلاثاء 7 – 10 مساءً · الخميس 12 – 2 ظهرًا', en: 'Tue 7–10 pm · Thu 12–2 pm' },
    map: 'https://maps.app.goo.gl/qH9EdKL5osnxqDEYA',
  },
] as const;

export const clinicFor = (name: string) => clinics.find((c) => c.match.test(name));
