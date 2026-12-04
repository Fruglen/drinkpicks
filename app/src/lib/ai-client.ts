// Picks AI client. All AI calls go: app -> Supabase Edge Function -> Gemini (key never ships in the app).
// Runs in "demo AI" mode (canned answers built from the prototype) until the Edge Functions are
// deployed and EXPO_PUBLIC_AI_LIVE=1 is set in app/.env.local. Supabase being connected is not enough.
// Full M2 features (scan, plan, ask) build on these functions.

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
