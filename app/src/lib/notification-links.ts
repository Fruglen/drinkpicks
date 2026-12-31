// Which screens a notification may open. Anything else in a push is ignored.
const SCREENS = ['/parties', '/weekend-check', '/party/new', '/bar-stats'];

/** Who's coming, store quotes or the share screen of one party; a public party; or a plain screen. */
export function opensScreen(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  return (
    SCREENS.includes(url) ||
    /^\/party\/[A-Za-z0-9_-]{1,64}\/(invite\/guests|quotes|share)$/.test(url) ||
    /^\/public-party\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(url)
  );
}
