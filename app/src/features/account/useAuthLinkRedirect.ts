// A sign-in email link can open the app on any path (older emails used drinkpicks://sign-in).
// Send every one of them to the /auth screen, which signs the person in.
import * as Linking from 'expo-linking';
import { router, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { firstTimeFor, parseAuthLink, setPendingAuthLink } from '@/lib/auth-links';

export function useAuthLinkRedirect(enabled: boolean) {
  const url = Linking.useLinkingURL();
  const segments = useSegments();
  const onAuth = segments[0] === 'auth';
  useEffect(() => {
    if (!enabled || onAuth || !url) return;
    const link = parseAuthLink(url);
    if (!link || !firstTimeFor(url)) return;
    setPendingAuthLink(link);
    router.replace('/auth');
  }, [enabled, onAuth, url]);
}
