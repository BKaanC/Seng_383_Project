const { generateSummary, aiMode, AiUnavailableError } = require('../ai');
const { MOCK_SUMMARY } = require('../ai/mockClient');
const { DEFAULT_MODEL } = require('../ai/geminiClient');

const prompts = { systemPrompt: 'You summarise a week.', userPrompt: 'Events: none.' };
const AI_VARIABLES = ['AI_MODE', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'AI_TIMEOUT_MS'];
const savedEnv = {};

function geminiAnswer(parts) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ candidates: [{ content: { role: 'model', parts } }] }),
  };
}

beforeEach(() => {
  for (const name of AI_VARIABLES) {
    savedEnv[name] = process.env[name];
    delete process.env[name];
  }
});

afterEach(() => {
  for (const name of AI_VARIABLES) {
    if (savedEnv[name] === undefined) delete process.env[name];
    else process.env[name] = savedEnv[name];
  }
  jest.restoreAllMocks();
});

describe('mock mode (FR-M8-06)', () => {
  test('is the default when AI_MODE is not set', () => {
    expect(aiMode()).toBe('mock');
  });

  test('returns the fixed summary without calling the AI service', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    process.env.AI_MODE = 'mock';

    const result = await generateSummary(prompts);

    expect(result).toEqual({ text: MOCK_SUMMARY, mode: 'mock' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('the fixed summary says it is only a suggestion (FR-M8-05)', () => {
    expect(MOCK_SUMMARY).toMatch(/yalnızca bir öneridir/);
  });
});

describe('gemini mode', () => {
  beforeEach(() => {
    process.env.AI_MODE = 'gemini';
    process.env.GEMINI_API_KEY = 'test-key';
  });

  test('sends the prompts to Gemini with the key in a header and returns the text', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(geminiAnswer([{ text: '  Ali had a good week.' }, { text: ' Keep going.  ' }]));

    const result = await generateSummary(prompts);

    expect(result).toEqual({ text: 'Ali had a good week. Keep going.', mode: 'gemini' });
    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent`
    );
    expect(url).not.toContain('test-key');
    expect(options.method).toBe('POST');
    expect(options.headers['x-goog-api-key']).toBe('test-key');
    const body = JSON.parse(options.body);
    expect(body.systemInstruction.parts[0].text).toBe('You summarise a week.');
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'Events: none.' }] }]);
  });

  test('uses the model from GEMINI_MODEL', async () => {
    process.env.GEMINI_MODEL = 'gemini-flash-latest';
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(geminiAnswer([{ text: 'Summary' }]));

    await generateSummary(prompts);

    expect(fetchSpy.mock.calls[0][0]).toContain('/models/gemini-flash-latest:generateContent');
  });

  test('is unavailable without an API key and does not call the service', async () => {
    delete process.env.GEMINI_API_KEY;
    const fetchSpy = jest.spyOn(global, 'fetch');

    await expect(generateSummary(prompts)).rejects.toThrow(new AiUnavailableError('GEMINI_API_KEY is not set'));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test.each([
    ['the service cannot be reached', () => Promise.reject(new TypeError('fetch failed')), /cannot be reached/],
    [
      'the service is too slow',
      () => Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })),
      /did not answer within 20000 ms/,
    ],
    ['the service returns an error', () => Promise.resolve({ ok: false, status: 429 }), /HTTP 429/],
    ['the answer is not JSON', () => Promise.resolve({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); } }), /empty answer/],
    ['the answer has no text', () => Promise.resolve(geminiAnswer([{ text: '   ' }])), /empty answer/],
    ['the answer has no candidates', () => Promise.resolve({ ok: true, status: 200, json: async () => ({}) }), /empty answer/],
  ])('is unavailable when %s (FR-M8-07)', async (_, answer, message) => {
    jest.spyOn(global, 'fetch').mockImplementation(answer);

    const error = await generateSummary(prompts).catch((err) => err);

    expect(error).toBeInstanceOf(AiUnavailableError);
    expect(error.message).toMatch(message);
  });

  test('stops waiting after AI_TIMEOUT_MS', async () => {
    process.env.AI_TIMEOUT_MS = '50';
    // A service that never answers: the request ends only when the signal aborts it.
    jest.spyOn(global, 'fetch').mockImplementation(
      (url, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
        })
    );

    await expect(generateSummary(prompts)).rejects.toThrow('The AI service did not answer within 50 ms');
  });
});

test('an unknown AI_MODE is reported as unavailable', async () => {
  process.env.AI_MODE = 'openai';

  await expect(generateSummary(prompts)).rejects.toThrow(AiUnavailableError);
});
