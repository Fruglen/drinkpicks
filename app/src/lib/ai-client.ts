// Picks AI client. All AI calls go: app -> Supabase Edge Function -> Gemini (key never ships in the app).
// Runs in "demo AI" mode (canned answers built from the prototype) until the Edge Functions are
// deployed and EXPO_PUBLIC_AI_LIVE=1 is set in app/.env.local. Supabase being connected is not enough.
// Full M2 features (scan, plan, ask) build on these functions.
import { supabase } from './supabase';

export function isDemoAI(): boolean {
  return !(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_AI_LIVE === '1');
}

export const AI_SAFETY_RULES = [
  'Never encourage drinking more or drinking now.',
  'No content for anyone under 21.',
  'Suggest water and non-alcoholic options at parties.',
  'No medical advice.',
  'No brand favoritism or paid placement.',
  'Keep answers short.',
].join(' ');

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Live answer from Picks AI (Gemini through the picks-ai Edge Function), or why there isn't one. */
export type AskResult = { answer: string } | { error: string; fallback: boolean };

/**
 * Asks Picks AI about the bar. `fallback: true` means use the on-phone answer instead, quietly
 * (demo mode, offline, not set up yet, signed out). `fallback: false` errors are shown as they are (limits).
 */
export async function askPicks(question: string, bottles: { name: string; category: string; level: number }[]): Promise<AskResult> {
  if (isDemoAI()) return { error: 'demo', fallback: true };
  const sb = supabase();
  if (!sb) return { error: 'off', fallback: true };
  try {
    const { data, error } = await sb.functions.invoke<{ answer?: string; error?: string }>('picks-ai', {
      body: { question: question.slice(0, 200), bottles: bottles.slice(0, 80).map((b) => ({ name: b.name, category: b.category, level: b.level })) },
    });
    if (data?.answer) return { answer: data.answer };
    const status = (error as { context?: Response } | null)?.context?.status;
    if (status === 429) {
      const body = await (error as { context: Response }).context.json().catch(() => ({}));
      return { error: (body as { error?: string }).error ?? 'Picks AI is busy. Try again soon.', fallback: false };
    }
    return { error: 'unavailable', fallback: true };
  } catch {
    return { error: 'unavailable', fallback: true };
  }
}
