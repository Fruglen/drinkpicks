// drinkpicks://household/{code}: opens the Household bar screen with the code filled in.
import { Redirect, useLocalSearchParams } from 'expo-router';
import { normalizeCode } from '@/lib/household';

export default function HouseholdLink() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={{ pathname: '/household', params: { code: normalizeCode(code) } }} />;
}
