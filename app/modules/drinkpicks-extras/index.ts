import { requireOptionalNativeModule } from 'expo';

export type Countdown = { partyId: string; title: string; startsAt: number; showAt: number; covered: number; total: number };

type Extras = {
  setShared(json: string | null): void;
  chatClaims(): Record<string, string>;
  cutOutBottle?(photo: string): Promise<string | null>;
  setCountdown(next: Countdown | null): Promise<void>;
};

/** Null on Android, on the web and in tests. */
export default requireOptionalNativeModule<Extras>('DrinkpicksExtras');
