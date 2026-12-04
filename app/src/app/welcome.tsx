import { Button } from '@/design/components/Button';
import { Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { useStore } from '@/state/store';
import * as repo from '@/data/repos';

export default function Welcome() {
  const mutate = useStore((s) => s.mutate);
  return (
    <Screen>
      <Text variant="hero">Drinkpicks</Text>
      <Button
        label="I'm 21 or older. Let's go"
        onPress={() => mutate((db) => repo.updateProfile(db, { ageConfirmedAt: new Date().toISOString(), onboarded: true }))}
      />
    </Screen>
  );
}
