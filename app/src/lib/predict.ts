// Hook for a future drink-prediction model.
//
// Today the party planner ranks drinks with plain rules (lib/plan-party.ts). Later a trained
// model can be plugged in here without touching any screen:
//   registerPredictor(async (input) => (await fetch(...)).json())
// The Supabase Edge Function `predict-drinks` is the planned home for it. Training data comes
// from the anonymous `drink_signal` table (party type, crowd, city, drink, event; no user ids).
import type { Crowd } from './crowd';
import type { PartyKind } from './party-kinds';

export type PredictInput = {
  kind: PartyKind;
  crowd: Crowd | null;
  guests: number;
  city: string | null;
  /** Names the host typed, plus drinks guests on the app have. */
  known: string[];
};

export type Prediction = { name: string; category?: string | null; score: number };

export type DrinkPredictor = (input: PredictInput) => Promise<Prediction[]>;

let predictor: DrinkPredictor | null = null;

export function registerPredictor(p: DrinkPredictor | null) {
  predictor = p;
}

/** Model picks, best first. Empty when no model is plugged in or it fails (the rules still work). */
export async function predictDrinks(input: PredictInput, timeoutMs = 4000): Promise<Prediction[]> {
  if (!predictor) return [];
  try {
    const out = await Promise.race([predictor(input), new Promise<Prediction[]>((r) => setTimeout(() => r([]), timeoutMs))]);
    return out.filter((p) => p && typeof p.name === 'string' && p.name.trim()).sort((a, b) => b.score - a.score).slice(0, 8);
  } catch {
    return [];
  }
}
