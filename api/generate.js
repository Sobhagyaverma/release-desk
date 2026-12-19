import { callModel } from '../lib/gemini.js';
import { buildPrompt, schemaFor, validate, TYPES, BLOCKS } from '../lib/prompt.js';

// shortcut: in-memory, per instance, resets on cold start; use a shared store if it gets abused
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter(t => now - t < 60_000);
  if (recent.length >= 5) return true;
  hits.set(ip, [...recent, now]);
  return false;
}

function badField({ topic, type, block }) {
  if (typeof topic !== 'string' || !topic.trim() || topic.trim().length > 300) return 'Enter a topic of 1 to 300 characters.';
  if (!TYPES.includes(type)) return 'Choose song or short film.';
  if (block !== undefined && !BLOCKS.includes(block)) return 'Unknown block.';
}

export default async function handler(req, res) {
  const send = (code, error) => res.status(code).json({ error });
  if (req.method !== 'POST') return send(405, 'Use POST.');
  const input = req.body && typeof req.body === 'object' ? req.body : {};
  const bad = badField(input);
  if (bad) return send(400, bad);

  const own = req.headers['x-user-key'];
  const key = own || process.env.GEMINI_API_KEY;
  if (!key) return send(500, 'Server has no API key.');
  if (!own && limited(String(req.headers['x-forwarded-for']).split(',')[0])) return send(429, 'Too many requests. Wait a minute.');

  try {
    const prompt = buildPrompt({ ...input, topic: input.topic.trim() });
    const data = await callModel(prompt, schemaFor(input.block), key);
    return res.status(200).json(validate(data, input.block));
  } catch (err) {
    console.error('generate failed:', err.status ?? '', err.message);
    if (err.status === 429) return send(429, 'Free quota is used up. Add your own key below.');
    if (err.status === 401 || err.status === 403) return send(401, 'That API key was rejected.');
    return send(502, 'The AI reply failed. Try again.');
  }
}
