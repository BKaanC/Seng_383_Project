import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SummaryFeedback from './SummaryFeedback'

function jsonResponse(body, ok = true, status = 200) {
  return { ok, status, json: async () => body }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function button(name) {
  return screen.getByRole('button', { name })
}

describe('SummaryFeedback (FR-M8-09)', () => {
  it('asks whether the summary was useful, with nothing chosen yet', () => {
    render(<SummaryFeedback childId={1} week="2026-11-30" />)

    expect(screen.getByRole('group', { name: 'Bu özet faydalı mıydı?' })).toBeTruthy()
    expect(button('Faydalı').getAttribute('aria-pressed')).toBe('false')
    expect(button('Yanlış').getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('sends the answer for the week and marks the chosen button', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ week: '2026-11-30', rating: 'useful' }))

    render(<SummaryFeedback childId={1} week="2026-11-30" />)
    fireEvent.click(button('Faydalı'))

    expect((await screen.findByRole('status')).textContent).toBe('Geri bildiriminiz kaydedildi.')
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/children/1/summary/feedback')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({ week: '2026-11-30', rating: 'useful' })
    expect(button('Faydalı').getAttribute('aria-pressed')).toBe('true')
    expect(button('Yanlış').getAttribute('aria-pressed')).toBe('false')
  })

  it('lets the user change their answer', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({}))

    render(<SummaryFeedback childId={1} week="2026-11-30" />)
    fireEvent.click(button('Faydalı'))
    await screen.findByRole('status')
    fireEvent.click(button('Yanlış'))

    await vi.waitFor(() => expect(button('Yanlış').getAttribute('aria-pressed')).toBe('true'))
    expect(button('Faydalı').getAttribute('aria-pressed')).toBe('false')
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ week: '2026-11-30', rating: 'wrong' })
  })

  it('disables the buttons while the answer is being saved', async () => {
    let answer
    vi.spyOn(globalThis, 'fetch').mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      })
    )

    render(<SummaryFeedback childId={1} week="2026-11-30" />)
    fireEvent.click(button('Yanlış'))

    expect(button('Faydalı').disabled).toBe(true)
    expect(button('Yanlış').disabled).toBe(true)
    answer(jsonResponse({}))
    await screen.findByRole('status')
    expect(button('Faydalı').disabled).toBe(false)
  })

  it.each([
    [
      'the server refuses it',
      () => Promise.resolve(jsonResponse({ error: 'No access to this child' }, false, 403)),
      'Geri bildirim kaydedilemedi (HTTP 403).',
    ],
    ['the server cannot be reached', () => Promise.reject(new TypeError('fetch failed')), 'Sunucuya ulaşılamadı.'],
  ])('shows a message and marks nothing when %s', async (_, answer, message) => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(answer)

    render(<SummaryFeedback childId={1} week="2026-11-30" />)
    fireEvent.click(button('Faydalı'))

    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(button('Faydalı').getAttribute('aria-pressed')).toBe('false')
    expect(button('Faydalı').disabled).toBe(false)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
