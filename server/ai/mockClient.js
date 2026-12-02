// FR-M8-06: mock mode returns a fixed summary without calling the AI service.
// Used in tests, in CI and when no API key is set up.
const MOCK_SUMMARY = [
  'Bu hafta planlanan etkinliklerin çoğu gerçekleşti ve görevlerin bir kısmı tamamlandı.',
  'Uzman gözlemlerinde dil ve sosyal alanlarda olumlu gelişmeler not edildi.',
  'Bu özet yalnızca bir öneridir; tanı koymaz ve karar vermez.',
].join(' ');

async function generate() {
  return MOCK_SUMMARY;
}

module.exports = { generate, MOCK_SUMMARY };
