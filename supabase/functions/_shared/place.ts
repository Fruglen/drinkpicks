// Where the party is, for the guest map and the forecast. All free and keyless:
// US Census geocoder (public domain) for street addresses, OpenStreetMap Nominatim (light use,
// one lookup per invite change, credited on the page) for places, and the US National Weather Service.
import { db, type InviteRow } from './invite.ts';

const UA = 'Drinkpicks/1.0 (https://fruglen.github.io/drinkpicks/support/)';

async function getJson(url: string, ms = 4000): Promise<any> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function census(q: string): Promise<[number, number] | null> {
  const j = await getJson(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(q)}&benchmark=Public_AR_Current&format=json`);
  const m = j?.result?.addressMatches?.[0]?.coordinates;
  return m ? [m.y, m.x] : null;
}

async function nominatim(q: string): Promise<[number, number] | null> {
  const j = await getJson(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`);
  return j?.[0] ? [Number(j[0].lat), Number(j[0].lon)] : null;
}

/** Looks the place up once per change of address or place, and keeps it on the invite. */
export async function ensureGeo(inv: InviteRow): Promise<{ lat: number; lon: number } | null> {
  const q = (inv.address?.trim() || inv.place_name.trim()).slice(0, 300);
  if (!q) return null;
  if (inv.geo_query === q) return inv.lat != null && inv.lon != null ? { lat: inv.lat, lon: inv.lon } : null;
  let hit: [number, number] | null = null;
  try {
    hit = inv.address ? (await census(q)) ?? (await nominatim(q)) : await nominatim(q);
  } catch {
    return null; // Try again next time.
  }
  await db.from('invites').update({ lat: hit?.[0] ?? null, lon: hit?.[1] ?? null, geo_query: q }).eq('id', inv.id);
  return hit ? { lat: hit[0], lon: hit[1] } : null;
}

const cache = new Map<string, { at: number; value: Forecast | null }>();
export type Forecast = { temp: number; unit: string; short: string; when: string };

/** The National Weather Service forecast for the party's time, when it is within 7 days. US only. */
export async function forecastFor(lat: number, lon: number, startsAt: string): Promise<Forecast | null> {
  const start = Date.parse(startsAt);
  if (start - Date.now() > 7 * 86_400_000 || start < Date.now() - 6 * 3600_000) return null;
  const key = `${lat.toFixed(2)},${lon.toFixed(2)},${new Date(start).toISOString().slice(0, 13)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.value;
  let value: Forecast | null = null;
  try {
    const pt = await getJson(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`);
    const fc = await getJson(pt.properties.forecastHourly);
    const periods: any[] = fc?.properties?.periods ?? [];
    const p = periods.find((x) => Date.parse(x.startTime) <= start && start < Date.parse(x.endTime)) ?? null;
    if (p) value = { temp: p.temperature, unit: p.temperatureUnit, short: p.shortForecast, when: p.startTime };
  } catch {
    value = null;
  }
  cache.set(key, { at: Date.now(), value });
  return value;
}
