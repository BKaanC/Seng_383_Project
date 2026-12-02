import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

function fillForm(form, { area, observedOn, text }) {
  if (area) fireEvent.change(within(form).getByLabelText('Gelişim alanı'), { target: { value: area } })
  if (observedOn) fireEvent.change(within(form).getByLabelText('Gözlem tarihi'), { target: { value: observedOn } })
  if (text) fireEvent.change(within(form).getByLabelText('Gözlem'), { target: { value: text } })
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

  describe('adding an observation (FR-M5-01)', () => {
    it('lets a linked specialist add an observation that appears in date order', async () => {
      const social = {
        ...language,
        id: 3,
        area: 'social',
        observedOn: '2026-11-30',
        text: 'Shared the toys with a friend.',
      }
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(jsonResponse([language, motor]))
        .mockResolvedValueOnce(jsonResponse(social, true, 201))

      render(<ObservationList childId={1} role="specialist" />)
      const form = await screen.findByRole('form', { name: 'Gözlem ekle' })
      fillForm(form, { area: 'social', observedOn: '2026-11-30', text: '  Shared the toys with a friend.  ' })
      fireEvent.click(within(form).getByRole('button', { name: 'Gözlemi kaydet' }))

      expect(await screen.findByText('Shared the toys with a friend.')).toBeTruthy()
      const [url, options] = fetchMock.mock.calls[1]
      expect(url).toBe('/api/children/1/observations')
      expect(options.method).toBe('POST')
      expect(JSON.parse(options.body)).toEqual({
        area: 'social',
        observedOn: '2026-11-30',
        text: 'Shared the toys with a friend.',
      })
      // Same date as the motor observation but added later, so it comes first.
      const texts = screen.getAllByRole('listitem').map((item) => item.querySelector('p').textContent)
      expect(texts).toEqual([
        'Named five animals without help.',
        'Shared the toys with a friend.',
        'Climbed the stairs alone.',
      ])
      expect(within(form).getByLabelText('Gözlem').value).toBe('')
    })

    it('does not show the form to the parent', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([language]))

      render(<ObservationList childId={1} role="parent" />)

      await screen.findByText('Named five animals without help.')
      expect(screen.queryByRole('form', { name: 'Gözlem ekle' })).toBeNull()
    })

    it('does not show the form to a specialist who is not linked', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ error: 'Forbidden' }, false, 403))

      render(<ObservationList childId={1} role="specialist" />)

      await screen.findByRole('alert')
      expect(screen.queryByRole('form', { name: 'Gözlem ekle' })).toBeNull()
    })

    it.each([
      ['the date is missing', { text: 'Some text' }, 'Gözlem tarihini gün, ay ve yıl olarak seçin.'],
      ['the text is empty', { observedOn: '2026-12-01', text: '   ' }, 'Gözlem metnini yazın.'],
    ])('shows a message and sends nothing when %s', async (_name, values, message) => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([]))

      render(<ObservationList childId={1} role="specialist" />)
      const form = await screen.findByRole('form', { name: 'Gözlem ekle' })
      fillForm(form, values)
      fireEvent.click(within(form).getByRole('button', { name: 'Gözlemi kaydet' }))

      expect((await within(form).findByRole('alert')).textContent).toBe(message)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('shows the error from the API and keeps what was typed', async () => {
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(jsonResponse([]))
        .mockResolvedValueOnce(jsonResponse({ error: 'text must be at most 1000 characters' }, false, 400))

      render(<ObservationList childId={1} role="specialist" />)
      const form = await screen.findByRole('form', { name: 'Gözlem ekle' })
      fillForm(form, { observedOn: '2026-12-01', text: 'Too long' })
      fireEvent.click(within(form).getByRole('button', { name: 'Gözlemi kaydet' }))

      expect((await within(form).findByRole('alert')).textContent).toBe(
        'Gözlem kaydedilemedi: text must be at most 1000 characters'
      )
      expect(within(form).getByLabelText('Gözlem').value).toBe('Too long')
      expect(screen.getByText('Henüz gözlem yok.')).toBeTruthy()
    })
  })

  describe('editing an observation (FR-M5-02, FR-M5-05)', () => {
    const colleague = {
      ...language,
      id: 4,
      specialistId: 5,
      specialistName: 'Elif Şahin',
      observedOn: '2026-11-29',
      text: 'Counted to twenty.',
    }

    it('shows the edit button only on the specialist’s own observations', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([language, colleague]))

      render(<ObservationList childId={1} role="specialist" userId={3} />)

      const items = await screen.findAllByRole('listitem')
      expect(within(items[0]).getByRole('button', { name: 'Düzenle' })).toBeTruthy()
      expect(within(items[1]).queryByRole('button', { name: 'Düzenle' })).toBeNull()
    })

    it('does not let the parent edit', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([language]))

      render(<ObservationList childId={1} role="parent" userId={2} />)

      await screen.findByText('Named five animals without help.')
      expect(screen.queryByRole('button', { name: 'Düzenle' })).toBeNull()
    })

    it('saves the changes and shows the observation as edited, in date order', async () => {
      const updated = {
        ...language,
        observedOn: '2026-11-28',
        text: 'Named seven animals without help.',
        editedAt: '2026-12-02 09:15:00',
      }
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(jsonResponse([language, motor]))
        .mockResolvedValueOnce(jsonResponse(updated))

      render(<ObservationList childId={1} role="specialist" userId={3} />)
      const [first] = await screen.findAllByRole('listitem')
      fireEvent.click(within(first).getByRole('button', { name: 'Düzenle' }))

      const form = screen.getByRole('form', { name: 'Gözlemi düzenle' })
      expect(within(form).getByLabelText('Gözlem').value).toBe('Named five animals without help.')
      expect(within(form).getByLabelText('Gözlem tarihi').value).toBe('2026-12-01')
      fillForm(form, { observedOn: '2026-11-28', text: 'Named seven animals without help.' })
      fireEvent.click(within(form).getByRole('button', { name: 'Değişiklikleri kaydet' }))

      expect(await screen.findByText('Named seven animals without help.')).toBeTruthy()
      expect(screen.queryByRole('form', { name: 'Gözlemi düzenle' })).toBeNull()
      const [url, options] = fetchMock.mock.calls[1]
      expect(url).toBe('/api/observations/2')
      expect(options.method).toBe('PUT')
      expect(JSON.parse(options.body)).toEqual({
        area: 'language',
        observedOn: '2026-11-28',
        text: 'Named seven animals without help.',
      })
      // The new date is older than the motor observation, so it moves down.
      const items = screen.getAllByRole('listitem')
      expect(within(items[0]).getByText('Climbed the stairs alone.')).toBeTruthy()
      expect(within(items[1]).getByText('Düzenlendi (02.12.2026)')).toBeTruthy()
    })

    it('closes the form without saving when the specialist cancels', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([language]))

      render(<ObservationList childId={1} role="specialist" userId={3} />)
      fireEvent.click(await screen.findByRole('button', { name: 'Düzenle' }))
      const form = screen.getByRole('form', { name: 'Gözlemi düzenle' })
      fillForm(form, { text: 'Something else' })
      fireEvent.click(within(form).getByRole('button', { name: 'Vazgeç' }))

      expect(screen.queryByRole('form', { name: 'Gözlemi düzenle' })).toBeNull()
      expect(screen.getByText('Named five animals without help.')).toBeTruthy()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('keeps the form open and shows the error when the API refuses', async () => {
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(jsonResponse([language]))
        .mockResolvedValueOnce(
          jsonResponse(
            { error: 'Only a specialist linked to the child can edit an observation' },
            false,
            403
          )
        )

      render(<ObservationList childId={1} role="specialist" userId={3} />)
      fireEvent.click(await screen.findByRole('button', { name: 'Düzenle' }))
      const form = screen.getByRole('form', { name: 'Gözlemi düzenle' })
      fillForm(form, { text: 'Changed text' })
      fireEvent.click(within(form).getByRole('button', { name: 'Değişiklikleri kaydet' }))

      expect((await within(form).findByRole('alert')).textContent).toBe(
        'Gözlem kaydedilemedi: Only a specialist linked to the child can edit an observation'
      )
      expect(within(form).getByLabelText('Gözlem').value).toBe('Changed text')
    })
  })
})
