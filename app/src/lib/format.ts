const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const d = (iso: string | Date) => (typeof iso === 'string' ? new Date(iso) : iso);

/** "Dec 12" */
export const shortDate = (iso: string | Date) => `${MONTHS[d(iso).getMonth()]} ${d(iso).getDate()}`;
/** "Sat, Dec 12" */
export const dayDate = (iso: string | Date) => `${DAYS[d(iso).getDay()]}, ${shortDate(iso)}`;
/** "Saturday" */
export const weekday = (iso: string | Date) => DAYS_LONG[d(iso).getDay()];
/** "8 PM", "7:30 PM" */
export function time(iso: string | Date): string {
  const x = d(iso);
  const h = x.getHours();
  const m = x.getMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`;
}
/** "DEC" */
export const monthShort = (iso: string | Date) => MONTHS[d(iso).getMonth()].toUpperCase();

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5 || h >= 17) return 'Good evening';
  if (h < 12) return 'Good morning';
  return 'Good afternoon';
}

/** "1 bottle", "2 bottles" */
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export const money = (n: number) => `$${Math.round(n * 100) % 100 === 0 ? n.toFixed(0) : n.toFixed(2)}`;

/** Weekday number used by expo-notifications: 1 = Sunday ... 7 = Saturday. */
export const NOTIFY_DAY_NAMES = ['', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function hhmmLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const dt = new Date();
  dt.setHours(h, m, 0, 0);
  return time(dt);
}
