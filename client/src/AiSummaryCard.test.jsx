import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AiSummaryCard from './AiSummaryCard'

const summary = {
  week: '2026-11-30',
  role: 'parent',
  label: 'AI-generated',
  summary: 'Ali had a good week [G20].',
  mode: 'mock',
  sources: [
    { type: 'event', id: 10, code: 'E10', title: 'Yüzme', date: '2026-11-30' },
    { type: 'task', id: 20, code: 'G20', title: 'Read for 20 minutes', date: '2026-12-01' },
    { type: 'observation', id: 30, code: 'O30', area: 'social', date: '2026-12-02' },
  ],
}

function jsonResponse(body, ok = true, status = 200) {
  return { ok, status, json: async () => body }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function clickCreate() {
  fireEvent.click(screen.getByRole('button', { name: 'Özet oluştur' }))
}

describe('AiSummaryCard', () => {
  it('asks for the summary of the selected week only when the button is clicked (FR-M8-01)', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(summary))

    render(<AiSummaryCard childId={1} week="2026-11-30" />)
    expect(fetchMock).not.toHaveBeenCalled()
    clickCreate()

    expect(await screen.findByText('Ali had a good week [G20].')).toBeTruthy()
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/children/1/summary')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({ week: '2026-11-30' })
  })

  it('labels the summary AI-generated, says it is only a suggestion and lists the sources (FR-M8-04, FR-M8-05)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(summary))

    render(<AiSummaryCard childId={1} week="2026-11-30" />)
    clickCreate()

    const card = await screen.findByRole('article')
    expect(within(card).getByText('AI-generated')).toBeTruthy()
    expect(within(card).getByText(/Örnek özet \(mock mod\)/)).toBeTruthy()
    expect(within(card).getByText(/yalnızca bir öneridir/)).toBeTruthy()

    const links = within(card).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      '[E10] Etkinlik: Yüzme · 30.11.2026',
      '[G20] Görev: Read for 20 minutes · 01.12.2026',
      '[O30] Gözlem: Sosyal · 02.12.2026',
    ])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '#weekly-schedule-title',
      '#task-list-title',
      '#observations-title',
    ])
    expect(screen.getByRole('button', { name: 'Özeti yenile' })).toBeTruthy()
  })

  it('does not show the mock note for a real summary', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ ...summary, mode: 'gemini' }))

    render(<AiSummaryCard childId={1} week="2026-11-30" />)
    clickCreate()

    await screen.findByRole('article')
    expect(screen.queryByText(/mock mod/)).toBeNull()
  })

  it('disables the button while the summary is being made', async () => {
    let answer
    vi.spyOn(globalThis, 'fetch').mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      })
    )

    render(<AiSummaryCard childId={1} week="2026-11-30" />)
    clickCreate()

    expect(screen.getByText('Özet hazırlanıyor…')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Özet oluştur' }).disabled).toBe(true)
    answer(jsonResponse(summary))
    expect(await screen.findByRole('article')).toBeTruthy()
  })

  it('says so when the week has no records', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ ...summary, summary: null, mode: null, sources: [] })
    )

    render(<AiSummaryCard childId={1} week="2026-11-30" />)
    clickCreate()

    expect(await screen.findByText('Bu hafta özetlenecek kayıt yok.')).toBeTruthy()
    expect(screen.queryByRole('article')).toBeNull()
  })

  it.each([
    [
      'the AI service is unavailable (FR-M8-07)',
      () => Promise.resolve(jsonResponse({ error: 'The AI service is not available right now.' }, false, 503)),
      'AI özeti şu an oluşturulamıyor. Lütfen daha sonra tekrar deneyin.',
    ],
    ['the server cannot be reached', () => Promise.reject(new TypeError('fetch failed')), 'Sunucuya ulaşılamadı.'],
    [
      'the user has no access',
      () => Promise.resolve(jsonResponse({ error: 'No access to this child' }, false, 403)),
      'Özet oluşturulamadı (HTTP 403).',
    ],
    ['the answer is not a summary', () => Promise.resolve(jsonResponse({})), 'Özet oluşturulamadı.'],
  ])('shows a message when %s', async (_, answer, message) => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(answer)

    render(<AiSummaryCard childId={1} week="2026-11-30" />)
    clickCreate()

    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(screen.getByRole('button', { name: 'Özet oluştur' }).disabled).toBe(false)
  })

  it('asks under the summary whether it was useful, and starts again for a new summary (FR-M8-09)', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(summary))

    render(<AiSummaryCard childId={1} week="2026-11-30" />)
    clickCreate()

    const card = await screen.findByRole('article')
    const feedback = within(card).getByRole('group', { name: 'Bu özet faydalı mıydı?' })
    fireEvent.click(within(feedback).getByRole('button', { name: 'Faydalı' }))
    expect(await within(feedback).findByRole('status')).toBeTruthy()
    expect(fetchMock.mock.calls[1][0]).toBe('/api/children/1/summary/feedback')

    fireEvent.click(screen.getByRole('button', { name: 'Özeti yenile' }))
    const newCard = await screen.findByRole('article')
    expect(within(newCard).getByRole('button', { name: 'Faydalı' }).getAttribute('aria-pressed')).toBe('false')
    expect(within(newCard).queryByRole('status')).toBeNull()
  })

  it('does not ask for feedback when the week has no records', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ ...summary, summary: null, mode: null, sources: [] })
    )

    render(<AiSummaryCard childId={1} week="2026-11-30" />)
    clickCreate()

    await screen.findByText('Bu hafta özetlenecek kayıt yok.')
    expect(screen.queryByRole('group', { name: 'Bu özet faydalı mıydı?' })).toBeNull()
  })

  it('does not show the summary of another week after the week changes', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(summary))

    const { rerender } = render(<AiSummaryCard childId={1} week="2026-11-30" />)
    clickCreate()
    await screen.findByRole('article')

    rerender(<AiSummaryCard childId={1} week="2026-12-07" />)

    expect(screen.queryByRole('article')).toBeNull()
    expect(screen.getByRole('button', { name: 'Özet oluştur' })).toBeTruthy()
  })
})
