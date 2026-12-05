// Turns a sign-in's user agent into a short name people recognize. Pure, unit tested.

export type DeviceSession = { id: string; createdAt: string; lastUsedAt: string; userAgent: string; current: boolean };

/** "Drinkpicks on iPhone", "Safari on Mac", "Chrome on Windows", or "Unknown device". */
export function deviceLabel(ua: string): string {
  const s = ua || '';
  const where = /iPad/i.test(s)
    ? 'iPad'
    : /iPhone|CFNetwork|Darwin|okhttp\/.*ios|Expo.*ios/i.test(s) && !/Macintosh/i.test(s)
      ? 'iPhone'
      : /Android/i.test(s)
        ? 'Android'
        : /Macintosh|Mac OS X/i.test(s)
          ? 'Mac'
          : /Windows/i.test(s)
            ? 'Windows'
            : /Linux/i.test(s)
              ? 'Linux'
              : null;
  if (!where) return s ? 'Unknown device' : 'This app';
  const browser = /Mozilla/i.test(s)
    ? /Edg\//.test(s)
      ? 'Edge'
      : /Firefox|FxiOS/.test(s)
        ? 'Firefox'
        : /Chrome|CriOS/.test(s)
          ? 'Chrome'
          : /Safari/.test(s)
            ? 'Safari'
            : null
    : null;
  return `${browser ?? 'Drinkpicks'} on ${where}`;
}

/** Sign-ins this phone has not seen before, other than this one. */
export function newSessions(sessions: DeviceSession[], seen: string[]): DeviceSession[] {
  const known = new Set(seen);
  return sessions.filter((d) => !d.current && !known.has(d.id));
}
