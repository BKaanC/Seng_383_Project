const { buildPrompts, systemPromptFor } = require('../ai/prompts');

const records = {
  week: '2026-11-30',
  weekEnd: '2026-12-06',
  events: [
    {
      id: 4,
      title: 'Yüzme',
      description: 'Havuzda',
      startTime: '2026-11-30T17:00:00',
      endTime: '2026-11-30T18:00:00',
    },
  ],
  tasks: [
    { id: 7, title: 'Read for 20 minutes', area: 'language', dueDate: '2026-12-01', status: 'done' },
    { id: 8, title: 'Tidy your room', area: 'self_care', dueDate: '2026-12-02', status: 'pending' },
  ],
  observations: [{ id: 2, area: 'social', observedOn: '2026-12-01', text: 'Shared the toys.' }],
};

describe('summary prompts', () => {
  test('the parent and the specialist get different prompts (FR-M8-02)', () => {
    const parent = systemPromptFor('parent');
    const specialist = systemPromptFor('specialist');

    expect(parent).not.toBe(specialist);
    expect(parent).toMatch(/ebeveyne/);
    expect(specialist).toMatch(/uzmana/);
  });

  test.each(['parent', 'specialist'])(
    'the %s prompt forbids diagnosis, treatment and decisions (FR-M8-05)',
    (role) => {
      const prompt = systemPromptFor(role);
      expect(prompt).toMatch(/Tanı koyma/);
      expect(prompt).toMatch(/Tedavi, ilaç veya terapi önerme/);
      expect(prompt).toMatch(/Karar verme/);
      expect(prompt).toMatch(/yalnızca bir öneri/);
    }
  );

  test('there is no summary prompt for the child', () => {
    expect(() => systemPromptFor('child')).toThrow(/No summary prompt/);
  });

  test('the user prompt lists every record with its code', () => {
    const { userPrompt } = buildPrompts('parent', records);

    expect(userPrompt).toContain('Hafta: 2026-11-30 – 2026-12-06');
    expect(userPrompt).toContain('- [E4] 2026-11-30 17:00–18:00: Yüzme (Havuzda)');
    expect(userPrompt).toContain(
      '- [G7] Son tarih 2026-12-01, alan: Dil, durum: tamamlandı: Read for 20 minutes'
    );
    expect(userPrompt).toContain('- [G8] Son tarih 2026-12-02, alan: Öz bakım, durum: bekliyor: Tidy your room');
    expect(userPrompt).toContain('- [O2] 2026-12-01, alan: Sosyal: Shared the toys.');
  });

  test('an empty list is written as "Yok"', () => {
    const { userPrompt } = buildPrompts('specialist', { ...records, events: [], observations: [] });

    expect(userPrompt).toMatch(/Etkinlikler:\n- Yok/);
    expect(userPrompt).toMatch(/Uzman gözlemleri:\n- Yok/);
  });
});
