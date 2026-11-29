import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MyChildrenPage from './MyChildrenPage'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('MyChildrenPage', () => {
  it('lists the children the specialist is linked to', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 1,
          name: 'Ali Demir',
          specialistType: 'psychologist',
          linkedAt: '2026-11-22 10:30:00',
        },
      ],
    })

    render(<MyChildrenPage />)

    expect(await screen.findByText('Ali Demir')).toBeTruthy()
    expect(screen.getByText('Psikolog · Bağlantı tarihi 22.11.2026')).toBeTruthy()
    expect(globalThis.fetch.mock.calls[0][0]).toBe('/api/children')
  })

  it('shows a message when the specialist has no children', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => [] })

    render(<MyChildrenPage />)

    expect(await screen.findByText('Henüz bağlı olduğunuz bir çocuk yok.')).toBeTruthy()
  })

  it('shows an error when the list cannot be loaded', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'))

    render(<MyChildrenPage />)

    expect((await screen.findByRole('alert')).textContent).toBe('Çocuk listesi yüklenemedi.')
  })
})