import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RoleScreen from './RoleScreen'

const parent = { id: 2, name: 'Ayşe Demir', role: 'parent' }
const specialist = { id: 3, name: 'Zeynep Kaya', role: 'specialist' }
const child = { id: 1, name: 'Ali Demir', role: 'child' }

const ALI = { id: 1, name: 'Ali Demir' }
const ELIF = { id: 4, name: 'Elif Demir' }

const swimming = {
  id: 7,
  childId: 1,
  title: 'Yüzme',
  description: null,
  startTime: '2026-11-20T17:00:00',
  endTime: '2026-11-20T18:00:00',
}

// A small fake API: /api/children returns the given children,
// other GETs return the saved events, POST saves one.
function fakeApi(children = [ALI]) {
  const saved = []
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
    if (url === '/api/children') {
      return { ok: true, status: 200, json: async () => children }
    }
    if (options.method === 'POST') {
      saved.push(swimming)
      return { ok: true, status: 201, json: async () => swimming }
    }
    return { ok: true, status: 200, json: async () => [...saved] }
  })
}

const requestedUrls = () => globalThis.fetch.mock.calls.map(([url]) => url)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 20, 9, 0)) // Friday 20 November 2026
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('RoleScreen', () => {
  it.each([
    ['a parent', parent],
    ['a specialist', specialist],
  ])('shows the add event form and the schedule of the first child to %s (FR-M3-01)', async (_name, user) => {
    fakeApi()

    render(<RoleScreen user={user} />)

    expect(await screen.findByRole('form', { name: 'Etkinlik ekle' })).toBeTruthy()
    await screen.findByText('Pazartesi, 16 Kasım')
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/children/1/events?week=2026-11-16',
      expect.anything()
    )
  })

  it('shows a child their own schedule without the add event form (FR-M3-04)', async () => {
    fakeApi()

    render(<RoleScreen user={{ ...child, id: 5 }} />)

    await screen.findByText('Pazartesi, 16 Kasım')
    expect(screen.queryByRole('form', { name: 'Etkinlik ekle' })).toBeNull()
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/children/5/events?week=2026-11-16',
      expect.anything()
    )
  })

  it.each([
    ['a parent', parent],
    ['a specialist', specialist],
  ])('shows the observations of the first child to %s (FR-M5-03)', async (_name, user) => {
    fakeApi()

    render(<RoleScreen user={user} />)

    expect(await screen.findByRole('heading', { name: 'Gözlemler' })).toBeTruthy()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/children/1/observations', expect.anything())
  })

  it('does not show the observations to the child (FR-M5-04)', async () => {
    fakeApi()

    render(<RoleScreen user={child} />)

    await screen.findByText('Pazartesi, 16 Kasım')
    expect(screen.queryByRole('heading', { name: 'Gözlemler' })).toBeNull()
    expect(requestedUrls().some((url) => url.includes('/observations'))).toBe(false)
  })

  it.each([
    ['a parent', parent],
    ['a specialist', specialist],
  ])('shows the AI summary card to %s (FR-M8-01)', async (_name, user) => {
    fakeApi()

    render(<RoleScreen user={user} />)

    expect(await screen.findByRole('heading', { name: 'Haftalık AI özeti' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Özet oluştur' })).toBeTruthy()
  })

  it('does not show the AI summary card to the child', async () => {
    fakeApi()

    render(<RoleScreen user={child} />)

    await screen.findByText('Pazartesi, 16 Kasım')
    expect(screen.queryByRole('heading', { name: 'Haftalık AI özeti' })).toBeNull()
  })

  it('shows a new event in the schedule right after it is added', async () => {
    fakeApi()

    render(<RoleScreen user={parent} />)
    const friday = await screen.findByRole('region', { name: 'Cuma, 20 Kasım' })
    expect(within(friday).getByText('Etkinlik yok')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Başlık'), { target: { value: 'Yüzme' } })
    fireEvent.change(screen.getByLabelText('Başlangıç'), { target: { value: '17:00' } })
    fireEvent.change(screen.getByLabelText('Bitiş'), { target: { value: '18:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ekle' }))

    expect(await within(friday).findByText('Yüzme')).toBeTruthy()
    expect(within(friday).getByText('17:00–18:00')).toBeTruthy()
  })

  it('lets the parent choose another child and loads that child (FR-M2)', async () => {
    fakeApi([ALI, ELIF])

    render(<RoleScreen user={parent} />)
    await screen.findByText('Pazartesi, 16 Kasım')
    expect(requestedUrls()).toContain('/api/children/1/events?week=2026-11-16')

    fireEvent.change(screen.getByLabelText('Çocuk'), { target: { value: '4' } })

    await screen.findByText('Pazartesi, 16 Kasım')
    expect(screen.getByLabelText('Çocuk').value).toBe('4')
    await vi.waitFor(() =>
      expect(requestedUrls()).toContain('/api/children/4/events?week=2026-11-16')
    )
  })

  it('shows a message and no child screens when there is no child', async () => {
    fakeApi([])

    render(<RoleScreen user={parent} />)

    expect(await screen.findByText('Henüz kayıtlı bir çocuk yok.')).toBeTruthy()
    expect(screen.queryByRole('form', { name: 'Etkinlik ekle' })).toBeNull()
    expect(requestedUrls().some((url) => url.includes('/events'))).toBe(false)
  })

  it('does not ask for the child list when the user is a child', async () => {
    fakeApi()

    render(<RoleScreen user={child} />)

    await screen.findByText('Pazartesi, 16 Kasım')
    expect(requestedUrls()).not.toContain('/api/children')
    expect(screen.queryByLabelText('Çocuk')).toBeNull()
  })
})