// "Please update" rules. Pure functions only, so they are easy to test.
// Two levels:
// - soft: a newer version is on the App Store. A small card the person can put off for a few days.
// - hard: this version is below the minimum we still support. A full screen until they update.
// Policy comes from Supabase (app_versions) when accounts are on, and the newer-version check also
// reads the App Store's own listing, so the soft card works even before the table exists.

export type UpdatePolicy = {
  /** Lowest version that may still open. Below it, the hard screen shows. */
  minVersion: string | null;
  /** Newest version people can download. Above the running one, the soft card shows. */
  latestVersion: string | null;
  /** Optional line from us, shown on either screen. */
  message: string | null;
};

export type UpdateDecision = { kind: 'none' } | { kind: 'soft'; latest: string } | { kind: 'hard'; latest: string | null };

/** How long "Not now" hides the card for one version. */
export const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

/** Splits "1.2.10" into [1, 2, 10]. Anything that is not a number counts as 0. */
export function parseVersion(v: string): number[] {
  return v
    .trim()
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .slice(0, 3)
    .map((p) => {
      const n = parseInt(p, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
}

/** -1 if a is older than b, 0 if the same, 1 if newer. "1.0" equals "1.0.0". */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

export function isValidVersion(v: unknown): v is string {
  return typeof v === 'string' && /^v?\d+(\.\d+){0,2}$/.test(v.trim());
}

/** Combines the server row and the App Store listing: the higher "latest" wins; min only from the server. */
export function mergePolicy(server: Partial<UpdatePolicy> | null, storeVersion: string | null): UpdatePolicy {
  const serverLatest = isValidVersion(server?.latestVersion) ? server!.latestVersion! : null;
  const store = isValidVersion(storeVersion) ? storeVersion : null;
  let latest = serverLatest ?? store;
  if (serverLatest && store) latest = compareVersions(store, serverLatest) > 0 ? store : serverLatest;
  return {
    minVersion: isValidVersion(server?.minVersion) ? server!.minVersion! : null,
    latestVersion: latest,
    message: typeof server?.message === 'string' && server.message.trim() ? server.message.trim() : null,
  };
}

/**
 * What to show. snoozed holds the version the person said "Not now" to, and when.
 * A minimum above the newest known version is ignored (a typo must never lock everyone out).
 */
export function decideUpdate(
  current: string,
  policy: UpdatePolicy,
  snoozed: { version: string; at: number } | null,
  now: number,
): UpdateDecision {
  if (!isValidVersion(current)) return { kind: 'none' };
  const { minVersion, latestVersion } = policy;
  const minIsSane = !!minVersion && (!latestVersion || compareVersions(minVersion, latestVersion) <= 0);
  if (minIsSane && compareVersions(current, minVersion!) < 0) return { kind: 'hard', latest: latestVersion };
  if (latestVersion && compareVersions(current, latestVersion) < 0) {
    const quiet = snoozed && snoozed.version === latestVersion && now - snoozed.at < SNOOZE_MS;
    return quiet ? { kind: 'none' } : { kind: 'soft', latest: latestVersion };
  }
  return { kind: 'none' };
}
