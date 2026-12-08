export const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const AR_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

export const PAYMENTS = ['كاش', 'فيزا', 'محفظة', 'تحويل'];
export const ROLES = ['كاشير', 'باريستا', 'ويتر', 'مطبخ', 'مدير'];
export const SHIFTS = ['صباحي', 'مسائي', 'فليكس'];
export const PS_ROOMS = ['غرفة 1', 'غرفة 2', 'غرفة 3', 'غرفة 4'];
export const PARTY_HALLS = ['الصالة', 'التراس', 'الحديقة', 'المكان كله'];
export const B_STATUS = ['مبدئي', 'مؤكد', 'تم', 'ملغي'];

export const pad2 = (n) => (n < 10 ? '0' : '') + n;
export const num = (v) => {
  const x = parseFloat(v);
  return isNaN(x) ? 0 : x;
};

export function money(n) {
  const v = Math.round((num(n) + Number.EPSILON) * 100) / 100;
  return v.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
}
export function money0(n) {
  return Math.round(num(n)).toLocaleString('en-US') + ' ج.م';
}

export function fmtClock(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function fmtDay(dateStr) {
  if (!dateStr) return '';
  const p = String(dateStr).split('-');
  if (p.length < 3) return dateStr;
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  const t = todayStr();
  const label = AR_DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
  if (dateStr === t) return 'النهاردة · ' + d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
  const tm = new Date(Date.now() + 86400000);
  if (dateStr === todayStr(tm)) return 'بكرة · ' + d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
  return label;
}

export function elapsed(ms) {
  if (!ms) return '';
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 60) return 'من ' + m + ' دقيقة';
  const hr = Math.floor(m / 60);
  const r = m % 60;
  return 'من ' + hr + ' ساعة' + (r ? ' و' + r + ' د' : '');
}

export function addMinutes(time, mins) {
  const [h, m] = String(time || '00:00').split(':').map(Number);
  const total = (h || 0) * 60 + (m || 0) + Math.round(mins || 0);
  return pad2(Math.floor((total % 1440) / 60)) + ':' + pad2(total % 60);
}

export function catOf(categories, id) {
  return (categories || []).find((c) => c.id === id) || { id, ar: 'أخرى', en: 'OTHER', emoji: '🛍️' };
}

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export function uid(pre) {
  return pre + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
