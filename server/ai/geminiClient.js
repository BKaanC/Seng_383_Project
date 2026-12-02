const { AiUnavailableError } = require('./errors');

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const DEFAULT_TIMEOUT_MS = 20000;

// Calls the Gemini API (generateContent) with the key from server/.env (NFR-01).
// Every failure becomes an AiUnavailableError so the caller shows one clear message.
async function generate({ systemPrompt, userPrompt }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AiUnavailableError('GEMINI_API_KEY is not set');
  }
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;

  let res;
  try {
    res = await fetch(`${API_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.3 },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err.name === 'TimeoutError') {
      throw new AiUnavailableError(`The AI service did not answer within ${timeoutMs} ms`);
    }
    throw new AiUnavailableError('The AI service cannot be reached');
  }

  if (!res.ok) {
    throw new AiUnavailableError(`The AI service returned HTTP ${res.status}`);
  }

  const data = await res.json().catch(() => null);
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .map((part) => part.text)
        .filter((part) => typeof part === 'string')
        .join('')
        .trim()
    : '';
  if (!text) {
    throw new AiUnavailableError('The AI service returned an empty answer');
  }
  return text;
}

module.exports = { generate, DEFAULT_MODEL };
