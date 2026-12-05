// picks-ai: answers "What can I make?" questions with Google Gemini.
// The Gemini key lives only here, as the GEMINI_API_KEY secret. It never ships in the app.
// Signed-in users only. Rate-limited per person (a minute and a day) and for everyone (a day),
// so the free Gemini tier is never exceeded. Only the question and the bottle names, kinds and
// levels come in. No names, emails or photos are sent to Google.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { json, preflight } from '../_shared/invite.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-flash-latest';
const PER_MINUTE = 5;
const PER_DAY = 30;
const ALL_PER_DAY = Number(Deno.env.get('AI_DAILY_CAP') ?? 1000);

// Texas (TABC) and app rules. Kept in step with AI_SAFETY_RULES in app/src/lib/ai-client.ts.
const RULES = [
  'You are Picks, the helper inside Drinkpicks, a home bar app for adults 21 and over.',
  'Answer what the person can make with the bottles listed. Common kitchen items (ice, sugar, citrus, soda, juice) are fine.',
  'Answer in at most 3 short sentences, plain words, no lists, no markdown, no emoji.',
  'Never encourage drinking more or drinking now. No drinking games, no shots challenges.',
  'No prices, deals, coupons, stores or where to buy. No brand favoritism.',
  'No medical, pregnancy, driving or mixing-with-medicine advice. Say to ask a doctor if asked.',
  'If asked about anything that is not drinks or hosting, say you can only help with drinks from their bar.',
  'Always end with one short line suggesting water or a non-alcoholic option.',
].join(' ');

type Bottle = { name: string; category: string; level: number };

const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');

async function under(bucket: string, limit: number, seconds: number): Promise<boolean> {
  const { data, error } = await db.rpc('invite_rate_ok', { p_bucket: bucket, p_limit: limit, p_window_seconds: seconds });
  return error ? false : data === true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await db.auth.getUser(token);
  const uid = who?.user?.id;
  if (!uid) return json({ error: 'Sign in to use Picks AI.' }, 401);
  if (!KEY) return json({ error: 'not_set_up' }, 503);

  let body: { question?: unknown; bottles?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const question = clean(body.question, 200);
  if (question.length < 2) return json({ error: 'Ask a question first.' }, 400);
  const bottles: Bottle[] = (Array.isArray(body.bottles) ? body.bottles : []).slice(0, 80).map((b: Record<string, unknown>) => ({
    name: clean(b?.name, 80),
    category: clean(b?.category, 30),
    level: typeof b?.level === 'number' ? Math.max(0, Math.min(1, b.level)) : 0,
  })).filter((b) => b.name);

  if (!(await under(`ai:min:${uid}`, PER_MINUTE, 60))) return json({ error: 'One moment. Try again in a minute.' }, 429);
  if (!(await under(`ai:day:${uid}`, PER_DAY, 86_400))) return json({ error: "That's all the Picks AI questions for today. Try again tomorrow." }, 429);
  if (!(await under('ai:all', ALL_PER_DAY, 86_400))) return json({ error: 'Picks AI is busy today. Try again tomorrow.' }, 429);

  const shelf = bottles.length
    ? bottles.map((b) => `- ${b.name} (${b.category || 'other'}, ${b.level <= 0 ? 'empty' : `${Math.round(b.level * 100)}% left`})`).join('\n')
    : '(no bottles yet)';
  const prompt = `Bottles in my bar:\n${shelf}\n\nMy question: ${question}`;

  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: RULES }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 300, temperature: 0.6 },
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return json({ error: 'Picks AI did not answer. Try again.' }, 504);
  }
  if (res.status === 429) return json({ error: 'Picks AI is busy right now. Try again soon.' }, 429);
  if (!res.ok) return json({ error: 'Picks AI did not answer. Try again.' }, 502);

  const out = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const answer = (out.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').replace(/[*_#`]/g, '').trim().slice(0, 700);
  if (!answer) return json({ error: 'Picks AI did not answer. Try again.' }, 502);
  return json({ answer });
});
