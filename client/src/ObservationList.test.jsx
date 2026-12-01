import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ObservationList from './ObservationList'

const language = {
  id: 2,
  childId: 1,
  specialistId: 3,
  specialistName: 'Zeynep Kaya',
  area: 'language',
  observedOn: '2026-12-01',
  text: 'Named five animals without help.',
  createdAt: '2026-12-01 10:00:00',
  editedAt: null,
}

const motor = {
  ...language,
  id: 1,
  area: 'motor',
  observedOn: '2026-11-30',
  text: 'Climbed the stairs alone.',
  editedAt: '2026-11-30 18:00:00',
}

function jsonResponse(body, ok = true, status = 200) {
  return { ok, status, json: async () => body }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ObservationList', () => {
  it('shows the observations in the order the API returns them, newest first (FR-M5-03)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([language, motor]))

    render(<ObservationList childId={1} />)

    const items = await screen.findAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Named five animals without help.')).toBeTruthy()
    expect(within(items[0]).getByText(/Dil · 01\.12\.2026 · Zeynep Kaya/)).toBeTruthy()
    expect(within(items[1]).getByText(/Motor · 30\.11\.2026 · Zeynep Kaya/)).toBeTruthy()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/children/1/observations', expect.any(Object))
  })

  it('marks an edited observation with the edit date (FR-M5-02)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([language, motor]))

    render(<ObservationList childId={1} />)

    const items = await screen.findAllByRole('listitem')
    expect(within(items[0]).queryByText(/Düzenlendi/)).toBeNull()
    expect(within(items[1]).getByText('Düzenlendi (30.11.2026)')).toBeTruthy()
  })

  it('shows a message when there are no observations', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([]))

    render(<ObservationList childId={1} />)

    expect(await screen.findByText('Henüz gözlem yok.')).toBeTruthy()
  })

  it('explains who can see the observations when the API returns 403', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ error: 'Forbidden' }, false, 403))

    render(<ObservationList childId={1} />)

    expect((await screen.findByRole('alert')).textContent).toMatch(/ebeveyni ve bağlı uzmanları/)
  })

  it('shows an error when the observations cannot be loaded', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network down'))

    render(<ObservationList childId={1} />)

    expect((await screen.findByRole('alert')).textContent).toBe('Gözlemler yüklenemedi.')
  })
})
