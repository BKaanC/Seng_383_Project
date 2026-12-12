import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WeeklySchedule from './WeeklySchedule'

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function mockEvents(events) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => events,
  })
}

const events = [
  {
    id: 1,
    childId: 1,
    title: 'Speech therapy session',
    description: 'Weekly session.',
    startTime: '2026-11-09T10:00:00',
    endTime: '2026-11-09T10:45:00',
  },
  {
    id: 2,
    childId: 1,
    title: 'Swimming',
    description: null,
    startTime: '2026-11-13T17:00:00',
    endTime: '2026-11-13T18:00:00',
  },
  {
    id: 3,
    childId: 1,
    title: 'Reading time',
    description: null,
    startTime: '2026-11-13T19:30:00',
    endTime: '2026-11-13T20:00:00',
  },
]

describe('WeeklySchedule (FR-M3-02)', () => {
  it('asks the API for the events of the given week', async () => {
    mockEvents([])

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    expect(await screen.findByText('Pazartesi, 9 Kasım')).toBeTruthy()
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/children/1/events?week=2026-11-09',
      expect.anything()
    )
  })

  it('shows the week as the title and the seven days from Monday to Sunday', async () => {
    mockEvents([])

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('9–15 Kasım 2026')
    const days = await screen.findAllByRole('heading', { level: 3 })
    expect(days.map((day) => day.textContent)).toEqual([
      'Pazartesi, 9 Kasım',
      'Salı, 10 Kasım',
      'Çarşamba, 11 Kasım',
      'Perşembe, 12 Kasım',
      'Cuma, 13 Kasım',
      'Cumartesi, 14 Kasım',
      'Pazar, 15 Kasım',
    ])
  })

  it('shows each event under its own day with its time', async () => {
    mockEvents(events)

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    const monday = await screen.findByRole('region', { name: 'Pazartesi, 9 Kasım' })
    expect(within(monday).getByText('Speech therapy session')).toBeTruthy()
    expect(within(monday).getByText('10:00–10:45')).toBeTruthy()
    expect(within(monday).getByText('Weekly session.')).toBeTruthy()

    const friday = screen.getByRole('region', { name: 'Cuma, 13 Kasım' })
    const titles = within(friday)
      .getAllByRole('listitem')
      .map((item) => within(item).getByRole('strong').textContent)
    expect(titles).toEqual(['Swimming', 'Reading time'])
  })

  it('shows "Etkinlik yok" on days without events', async () => {
    mockEvents(events)

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    const tuesday = await screen.findByRole('region', { name: 'Salı, 10 Kasım' })
    expect(within(tuesday).getByText('Etkinlik yok')).toBeTruthy()
    expect(screen.getAllByText('Etkinlik yok')).toHaveLength(5)
  })

  it('shows the current week when no week is given', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 18, 12, 0)) // Wednesday 18 November 2026
    mockEvents([])

    render(<WeeklySchedule childId={1} />)

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('16–22 Kasım 2026')
    await screen.findByText('Pazartesi, 16 Kasım')
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/children/1/events?week=2026-11-16',
      expect.anything()
    )
  })

  it('sends the saved login token', async () => {
    sessionStorage.setItem(
      'synergy.session',
      JSON.stringify({ token: 'test-token', user: { id: 2, name: 'Ayşe', role: 'parent' } })
    )
    mockEvents([])

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    await screen.findByText('Pazartesi, 9 Kasım')
    const [, options] = globalThis.fetch.mock.calls[0]
    expect(options.headers.Authorization).toBe('Bearer test-token')
  })

  it('shows a loading message until the events arrive', () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}))

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    expect(screen.getByText('Yükleniyor…')).toBeTruthy()
  })

  it('shows an error message when the API is not reachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'))

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('shows an error message when the API answers with an error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})

describe('WeeklySchedule week buttons (FR-M3-03)', () => {
  it('moves to the next week and loads its events', async () => {
    mockEvents([])

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)
    await screen.findByText('Pazartesi, 9 Kasım')
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki hafta →' }))

    expect(await screen.findByText('Pazartesi, 16 Kasım')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('16–22 Kasım 2026')
    expect(globalThis.fetch).toHaveBeenLastCalledWith(
      '/api/children/1/events?week=2026-11-16',
      expect.anything()
    )
  })

  it('moves to the previous week, also across a month', async () => {
    mockEvents([])

    render(<WeeklySchedule childId={1} initialWeek="2026-11-02" />)
    await screen.findByText('Pazartesi, 2 Kasım')
    fireEvent.click(screen.getByRole('button', { name: '← Önceki hafta' }))

    expect(await screen.findByText('Pazartesi, 26 Ekim')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('26 Ekim – 1 Kasım 2026')
    expect(globalThis.fetch).toHaveBeenLastCalledWith(
      '/api/children/1/events?week=2026-10-26',
      expect.anything()
    )
  })

  it('does not show a late answer for a week the user already left', async () => {
    let answerFirstWeek
    vi.spyOn(globalThis, 'fetch')
      .mockReturnValueOnce(new Promise((resolve) => (answerFirstWeek = resolve)))
      .mockResolvedValueOnce({ ok: true, json: async () => [] })

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki hafta →' }))
    await screen.findByText('Pazartesi, 16 Kasım')

    answerFirstWeek({ ok: true, json: async () => events })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(screen.queryByText('Speech therapy session')).toBeNull()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('16–22 Kasım 2026')
  })
})

describe('editing an event (FR-M3-06)', () => {
  const own = { ...events[0], createdBy: 2 }
  const other = { ...events[1], createdBy: 3 }

  // GET returns the saved events; PUT saves the change and returns the event.
  function fakeApi({ putStatus = 200, putBody } = {}) {
    let saved = [own, other]
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
      if (options.method === 'PUT') {
        const body = JSON.parse(options.body)
        const updated = putBody ?? {
          ...own,
          title: body.title.trim(),
          description: body.description || null,
          startTime: `${body.date}T${body.startTime}:00`,
          endTime: `${body.date}T${body.endTime}:00`,
        }
        if (putStatus === 200) saved = saved.map((e) => (e.id === updated.id ? updated : e))
        return { ok: putStatus === 200, status: putStatus, json: async () => updated }
      }
      return { ok: true, status: 200, json: async () => saved }
    })
  }

  function editForm() {
    return screen.getByRole('form', { name: 'Etkinliği düzenle' })
  }

  it('shows the edit button only on events the user added', async () => {
    fakeApi()

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)

    expect(await screen.findByRole('button', { name: 'Speech therapy session etkinliğini düzenle' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Swimming etkinliğini düzenle' })).toBeNull()
  })

  it('shows no edit buttons without a user, e.g. to the child', async () => {
    fakeApi()

    render(<WeeklySchedule childId={1} initialWeek="2026-11-09" />)

    await screen.findByText('Speech therapy session')
    expect(screen.queryByRole('button', { name: /düzenle/ })).toBeNull()
  })

  it('opens the form with the current values and saves the change', async () => {
    const fetchMock = fakeApi()

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Speech therapy session etkinliğini düzenle' }))

    const form = editForm()
    expect(within(form).getByLabelText('Başlık').value).toBe('Speech therapy session')
    expect(within(form).getByLabelText('Tarih').value).toBe('2026-11-09')
    expect(within(form).getByLabelText('Başlangıç').value).toBe('10:00')
    expect(within(form).getByLabelText('Bitiş').value).toBe('10:45')
    expect(within(form).getByLabelText('Açıklama (isteğe bağlı)').value).toBe('Weekly session.')

    fireEvent.change(within(form).getByLabelText('Başlık'), { target: { value: 'Speech therapy' } })
    fireEvent.change(within(form).getByLabelText('Tarih'), { target: { value: '2026-11-10' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Kaydet' }))

    const tuesday = await screen.findByRole('region', { name: 'Salı, 10 Kasım' })
    expect(await within(tuesday).findByText('Speech therapy')).toBeTruthy()
    expect(screen.queryByRole('form', { name: 'Etkinliği düzenle' })).toBeNull()
    const monday = screen.getByRole('region', { name: 'Pazartesi, 9 Kasım' })
    expect(within(monday).getByText('Etkinlik yok')).toBeTruthy()

    const put = fetchMock.mock.calls.find(([, options]) => options?.method === 'PUT')
    expect(put[0]).toBe('/api/events/1')
    expect(JSON.parse(put[1].body)).toEqual({
      title: 'Speech therapy',
      date: '2026-11-10',
      startTime: '10:00',
      endTime: '10:45',
      description: 'Weekly session.',
    })
  })

  it('closes the form without saving when the user cancels', async () => {
    const fetchMock = fakeApi()

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Speech therapy session etkinliğini düzenle' }))
    fireEvent.change(within(editForm()).getByLabelText('Başlık'), { target: { value: 'Changed' } })
    fireEvent.click(within(editForm()).getByRole('button', { name: 'Vazgeç' }))

    expect(screen.queryByRole('form', { name: 'Etkinliği düzenle' })).toBeNull()
    expect(screen.getByText('Speech therapy session')).toBeTruthy()
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(false)
  })

  it('checks the times before sending (FR-M3-05)', async () => {
    const fetchMock = fakeApi()

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Speech therapy session etkinliğini düzenle' }))
    fireEvent.change(within(editForm()).getByLabelText('Bitiş'), { target: { value: '09:00' } })
    fireEvent.click(within(editForm()).getByRole('button', { name: 'Kaydet' }))

    expect(within(editForm()).getByRole('alert').textContent).toBe(
      'Bitiş saati başlangıç saatinden sonra olmalı.'
    )
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(false)
  })

  it('keeps the form open and shows the error from the server', async () => {
    fakeApi({ putStatus: 403, putBody: { error: 'Only the user who added the event can change it' } })

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Speech therapy session etkinliğini düzenle' }))
    fireEvent.change(within(editForm()).getByLabelText('Başlık'), { target: { value: 'Changed' } })
    fireEvent.click(within(editForm()).getByRole('button', { name: 'Kaydet' }))

    expect((await within(editForm()).findByRole('alert')).textContent).toBe(
      'Only the user who added the event can change it'
    )
    expect(within(editForm()).getByLabelText('Başlık').value).toBe('Changed')
    expect(within(editForm()).getByRole('button', { name: 'Kaydet' }).disabled).toBe(false)
  })
})

describe('deleting an event (FR-M3-06)', () => {
  const own = { ...events[0], createdBy: 2 }
  const other = { ...events[1], createdBy: 3 }

  // GET returns the events; DELETE answers with the given status.
  function fakeApi({ deleteStatus = 204, deleteBody = {} } = {}) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
      if (options.method === 'DELETE') {
        return { ok: deleteStatus === 204, status: deleteStatus, json: async () => deleteBody }
      }
      return { ok: true, status: 200, json: async () => [own, other] }
    })
  }

  const deleteButton = () => screen.findByRole('button', { name: 'Speech therapy session etkinliğini sil' })

  it('shows the delete button only on events the user added', async () => {
    fakeApi()

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)

    expect(await deleteButton()).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Swimming etkinliğini sil' })).toBeNull()
  })

  it('asks for confirmation before deleting', async () => {
    const fetchMock = fakeApi()

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await deleteButton())

    const confirm = screen.getByRole('group', { name: 'Silme onayı' })
    expect(within(confirm).getByText('Bu etkinlik silinsin mi?')).toBeTruthy()
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
  })

  it('deletes the event after "Evet, sil" and removes it from the day', async () => {
    const fetchMock = fakeApi()

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await deleteButton())
    fireEvent.click(screen.getByRole('button', { name: 'Evet, sil' }))

    const monday = screen.getByRole('region', { name: 'Pazartesi, 9 Kasım' })
    expect(await within(monday).findByText('Etkinlik yok')).toBeTruthy()
    expect(screen.getByText('Swimming')).toBeTruthy()
    const call = fetchMock.mock.calls.find(([, options]) => options?.method === 'DELETE')
    expect(call[0]).toBe('/api/events/1')
  })

  it('keeps the event when the user cancels', async () => {
    const fetchMock = fakeApi()

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await deleteButton())
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }))

    expect(screen.queryByRole('group', { name: 'Silme onayı' })).toBeNull()
    expect(screen.getByText('Speech therapy session')).toBeTruthy()
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
  })

  it('keeps the event and shows the error when the server refuses', async () => {
    fakeApi({ deleteStatus: 403, deleteBody: { error: 'No access to this child' } })

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await deleteButton())
    fireEvent.click(screen.getByRole('button', { name: 'Evet, sil' }))

    expect((await screen.findByRole('alert')).textContent).toBe('No access to this child')
    expect(screen.getByText('Speech therapy session')).toBeTruthy()
    expect(await deleteButton()).toBeTruthy()
  })

  it('shows a message when the server cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
      if (options.method === 'DELETE') throw new TypeError('fetch failed')
      return { ok: true, status: 200, json: async () => [own] }
    })

    render(<WeeklySchedule childId={1} userId={2} initialWeek="2026-11-09" />)
    fireEvent.click(await deleteButton())
    fireEvent.click(screen.getByRole('button', { name: 'Evet, sil' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Sunucuya ulaşılamadı. Sunucunun çalıştığından emin olun.'
    )
  })
})

