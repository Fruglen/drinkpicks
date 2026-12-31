// Usage analytics: which features people use, so we can plan updates.
// Sent to our own Supabase table (public.app_event) through log_events(). No third party.
//
// No personal data: no account id, email, name, bottle names, party names, city or free text.
// Each install gets a random id that is never linked to the account. Props are short enums only.
// Settings > Share usage stats turns it off; then nothing is queued or sent, and the install id
// is thrown away (a new one is made if it is turned back on).
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';
import { AppState, Platform } from 'react-native';
import { randomString } from './random';
import { supabase } from './supabase';

export type EventName =
  | 'app_opened'
  | 'screen_view'
  | 'bar_opened'
  | 'bar_shared'
  | 'bottle_added'
  | 'bottle_scanned'
  | 'shelf_scanned'
  | 'restock_tapped'
  | 'reorder_tapped'
  | 'restock_got'
  | 'store_link_opened'
  | 'party_drink_saved'
  | 'bottle_3d_sent'
  | 'level_updated'
  | 'party_created'
  | 'party_planned_ai'
  | 'guest_joined'
  | 'drink_claimed'
  | 'drink_voted'
  | 'recap_rated'
  | 'recap_shared'
  | 'wrapped_shared'
  | 'party_link_shared'
  | 'crowd_list_published'
  | 'crowd_list_copied'
  | 'party_join_asked'
  | 'party_join_answered'
  | 'store_chat_opened'
  | 'chip_in_added'
  | 'chip_in_pay_tapped'
  | 'trending_viewed'
  | 'pro_viewed'
  | 'party_pass_viewed';

type Prop = string | number | boolean;
type Props = Record<string, Prop>;
type Queued = { name: EventName; screen?: string; props: Props; at: string; install_id: string; session_id: string; app_version: string; os: string };

const OFF_KEY = 'analytics_off';
const ID_KEY = 'analytics_install_id';
const SESSION_GAP_MS = 30 * 60_000;
const MAX_QUEUE = 200;
const FLUSH_AT = 20;

let off: boolean | null = null;
let installId: string | null = null;
let sessionId = '';
let lastActive = 0;
let queue: Queued[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;

const randomId = (len = 24) => randomString(len);

/** Keep only short, plain values: no names or text a person typed. */
export function cleanProps(p: Props | undefined): Props {
  const out: Props = {};
  if (!p) return out;
  for (const [k, v] of Object.entries(p).slice(0, 6)) {
    if (!/^[a-z_]{1,24}$/.test(k)) continue;
    if (typeof v === 'string') {
      if (/^[a-z0-9_-]{1,24}$/i.test(v)) out[k] = v;
    } else if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[k] = v;
  }
  return out;
}

/** "/party/[id]" style names: route groups dropped, ids never included. */
export function screenName(segments: string[]): string {
  const parts = segments.filter((s) => !(s.startsWith('(') && s.endsWith(')')));
  return ('/' + parts.join('/')).slice(0, 60) || '/';
}

export async function isAnalyticsOn(): Promise<boolean> {
  if (off === null) off = (await Storage.getItem(OFF_KEY)) === '1';
  return !off;
}

export async function setAnalyticsOn(on: boolean): Promise<void> {
  off = !on;
  if (on) {
    await Storage.removeItem(OFF_KEY);
  } else {
    queue = [];
    installId = null;
    await Storage.setItem(OFF_KEY, '1');
    await Storage.removeItem(ID_KEY);
  }
}

async function ids(): Promise<string> {
  if (!installId) {
    installId = (await Storage.getItem(ID_KEY)) ?? null;
    if (!installId) {
      installId = randomId();
      await Storage.setItem(ID_KEY, installId);
    }
  }
  const now = Date.now();
  if (!sessionId || now - lastActive > SESSION_GAP_MS) sessionId = randomId(16);
  lastActive = now;
  return installId;
}

export async function flush(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const sb = supabase();
  if (!queue.length || !sb) return;
  const batch = queue.slice(0, 50);
  try {
    const { error } = await sb.rpc('log_events', { events: batch });
    if (!error) queue = queue.slice(batch.length);
  } catch {
    // keep them for the next try
  }
}

/** Record one action. Safe to call anywhere; it never throws and never blocks. */
export function track(name: EventName, props?: Props, screen?: string): void {
  void (async () => {
    try {
      if (!(await isAnalyticsOn())) return;
      const install_id = await ids();
      queue.push({
        name, screen, props: cleanProps(props), at: new Date().toISOString(), install_id, session_id: sessionId,
        app_version: Constants.expoConfig?.version ?? '0', os: Platform.OS === 'android' ? 'android' : 'ios',
      });
      if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
      if (queue.length >= FLUSH_AT) void flush();
      else if (!timer) timer = setTimeout(() => void flush(), 15_000);
    } catch {
      // analytics must never break the app
    }
  })();
}

export const trackScreen = (segments: string[]) => track('screen_view', undefined, screenName(segments));

/** Call once at start-up: logs app_opened and a new one after 30 minutes away. Sends on background. */
export function startAnalytics(): void {
  if (started) return;
  started = true;
  track('app_opened');
  AppState.addEventListener('change', (s) => {
    if (s === 'active' && Date.now() - lastActive > SESSION_GAP_MS) track('app_opened');
    if (s === 'background') void flush();
  });
}
