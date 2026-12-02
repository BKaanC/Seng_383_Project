const mockClient = require('./mockClient');
const geminiClient = require('./geminiClient');
const { AiUnavailableError } = require('./errors');

// All AI calls go through this module (SDD). AI_MODE chooses the provider:
// "mock" (the default, used in tests and CI) or "gemini".
const CLIENTS = { mock: mockClient, gemini: geminiClient };

function aiMode() {
  return process.env.AI_MODE || 'mock';
}

// Returns { text, mode }. Throws AiUnavailableError when no summary can be made (FR-M8-07).
async function generateSummary({ systemPrompt, userPrompt }) {
  const mode = aiMode();
  const client = CLIENTS[mode];
  if (!client) {
    throw new AiUnavailableError(`Unknown AI_MODE "${mode}", use "mock" or "gemini"`);
  }
  const text = await client.generate({ systemPrompt, userPrompt });
  return { text, mode };
}

module.exports = { generateSummary, aiMode, AiUnavailableError };
