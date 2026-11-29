import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SpecialistsPage from './SpecialistsPage'

const ZEYNEP = {
  id: 1,
  childId: 1,
  specialistId: 3,
  name: 'Zeynep Kaya',
  specialistType: 'psychologist',
  linkedAt: '2026-11-22 10:30:00',
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function mockServer({ list = [], post, deleteStatus = 204 } = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
    const method = options.method ?? 'GET'
    if (method === 'GET') return { ok: true, status: 200, json: async () => list }
    if (method === 'POST') return post
    return { ok: deleteStatus === 204, status: deleteStatus, json: async () => ({ error: 'x' }) }
  })
}

function deleteCalls() {
  return globalThis.fetch.mock.calls.filter(([, options]) => options && options.method === 'DELETE')
}

describe('SpecialistsPage', () => {
  it('lists the linked specialists with type and link date', async () => {
    mockServer({ list: [ZEYNEP] })

    render(<SpecialistsPage childId={1} />)

    expect(await screen.findByText('Zeynep Kaya')).toBeTruthy()
    expect(screen.getByText('Psikolog · Bağlantı tarihi 22.11.2026')).toBeTruthy()
  })

  it('shows a message when nobody is linked', async () => {
    mockServer({ list: [] })

    render(<SpecialistsPage childId={1} />)

    expect(await screen.findByText('Henüz bağlı uzman yok.')).toBeTruthy()
  })

  it('shows an error when the list cannot be loaded', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'))

    render(<SpecialistsPage childId={1} />)

    expect((await screen.findByRole('alert')).textContent).toBe('Uzmanlar yüklenemedi.')
  })

  it('links a specialist by email and type and adds it to the list', async () => {
    mockServer({ post: { ok: true, status: 201, json: async () => ZEYNEP } })

    render(<SpecialistsPage childId={1} />)
    await screen.findByText('Henüz bağlı uzman yok.')
    fireEvent.change(screen.getByLabelText('Uzmanın e-postası'), {
      target: { value: 'zeynep@test.com' },
    })
    fireEvent.change(screen.getByLabelText('Uzmanlık türü'), {
      target: { value: 'psychologist' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Uzmanı bağla' }))

    expect(await screen.findByText('Zeynep Kaya')).toBeTruthy()
    const postCall = globalThis.fetch.mock.calls.find(([, o]) => o && o.method === 'POST')
    expect(postCall[0]).toBe('/api/children/1/specialists')
    expect(JSON.parse(postCall[1].body)).toEqual({
      email: 'zeynep@test.com',
      specialistType: 'psychologist',
    })
  })

  it('shows the error of the server, for example for an unknown email', async () => {
    mockServer({
      post: {
        ok: false,
        status: 404,
        json: async () => ({ error: 'No registered specialist with this email' }),
      },
    })

    render(<SpecialistsPage childId={1} />)
    await screen.findByText('Henüz bağlı uzman yok.')
    fireEvent.change(screen.getByLabelText('Uzmanın e-postası'), {
      target: { value: 'nobody@test.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Uzmanı bağla' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'No registered specialist with this email'
    )
  })

  it('asks for confirmation before removing a link, and cancel keeps it', async () => {
    mockServer({ list: [ZEYNEP] })

    render(<SpecialistsPage childId={1} />)
    await screen.findByText('Zeynep Kaya')
    fireEvent.click(screen.getByRole('button', { name: 'Zeynep Kaya bağlantısını kaldır' }))

    expect(screen.getByText('Bağlantıyı kaldırmak istediğinize emin misiniz?')).toBeTruthy()
    expect(deleteCalls()).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }))

    expect(screen.queryByText('Bağlantıyı kaldırmak istediğinize emin misiniz?')).toBeNull()
    expect(screen.getByText('Zeynep Kaya')).toBeTruthy()
    expect(deleteCalls()).toHaveLength(0)
  })

  it('removes the link after the user confirms', async () => {
    mockServer({ list: [ZEYNEP] })

    render(<SpecialistsPage childId={1} />)
    await screen.findByText('Zeynep Kaya')
    fireEvent.click(screen.getByRole('button', { name: 'Zeynep Kaya bağlantısını kaldır' }))
    fireEvent.click(screen.getByRole('button', { name: 'Evet, kaldır' }))

    await waitFor(() => expect(screen.queryByText('Zeynep Kaya')).toBeNull())
    expect(deleteCalls()[0][0]).toBe('/api/children/1/specialists/3')
  })
})