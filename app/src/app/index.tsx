import { Redirect } from 'expo-router';
import { useStore } from '@/state/store';

export default function Index() {
  const p = useStore((s) => s.profile);
  return <Redirect href={p?.ageConfirmedAt && p.onboarded ? '/bar' : '/welcome'} />;
}
