import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import DocumentsPage from './DocumentsPage'

const REPORT = {
  id: 7,
  childId: 1,
  fileName: 'report.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 2048,
  uploadedAt: '2026-12-09 12:00:00',
  uploadedBy: 2,
  uploaderName: 'Ayşe',
}

function response(status, data, blob) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    blob: async () => blob,
  }
}

function pdfFile(name = 'new.pdf') {
  return new File(['%PDF-1.4'], name, { type: 'application/pdf' })
}

function chooseFile(file) {
  fireEvent.change(screen.getByLabelText(/Dosya/), { target: { files: [file] } })
}

let fetchMock

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('DocumentsPage', () => {
  it('lists the documents with name, type, size and uploader (FR-M6-03)', async () => {
    fetchMock.mockResolvedValueOnce(response(200, [REPORT]))
    render(<DocumentsPage childId={1} />)

    expect(await screen.findByText('report.pdf')).toBeTruthy()
    expect(screen.getByText(/PDF · 2 KB · Ayşe/)).toBeTruthy()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/children/1/documents')
  })

  it('shows a message when there are no documents', async () => {
    fetchMock.mockResolvedValueOnce(response(200, []))
    render(<DocumentsPage childId={1} />)
    expect(await screen.findByText('Henüz doküman yok.')).toBeTruthy()
  })

  it('shows an error when the list cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(response(403, { error: 'No access to this child' }))
    render(<DocumentsPage childId={1} />)
    expect(await screen.findByText('Dokümanlar yüklenemedi.')).toBeTruthy()
  })

  it('rejects other file types in the browser (FR-M6-02)', async () => {
    fetchMock.mockResolvedValueOnce(response(200, []))
    render(<DocumentsPage childId={1} />)
    await screen.findByText('Henüz doküman yok.')

    chooseFile(new File(['hello'], 'notes.txt', { type: 'text/plain' }))

    expect(screen.getByText('Sadece PDF, JPEG ve PNG dosyaları yüklenebilir.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects files larger than 5 MB in the browser (FR-M6-02)', async () => {
    fetchMock.mockResolvedValueOnce(response(200, []))
    render(<DocumentsPage childId={1} />)
    await screen.findByText('Henüz doküman yok.')

    const big = pdfFile('big.pdf')
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 })
    chooseFile(big)

    expect(screen.getByText('Dosya en fazla 5 MB olabilir.')).toBeTruthy()
  })

  it('uploads the file as multipart and adds it to the list (FR-M6-01)', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, [REPORT]))
      .mockResolvedValueOnce(response(201, { ...REPORT, id: 8, fileName: 'new.pdf' }))
    render(<DocumentsPage childId={1} />)
    await screen.findByText('report.pdf')

    chooseFile(pdfFile())
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }))

    expect(await screen.findByText('new.pdf')).toBeTruthy()
    const [url, options] = fetchMock.mock.calls[1]
    expect(url).toBe('/api/children/1/documents')
    expect(options.method).toBe('POST')
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.body.get('file').name).toBe('new.pdf')
  })

  it('shows the error from the server when the upload fails', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, []))
      .mockResolvedValueOnce(response(400, { error: 'Only PDF, JPEG and PNG files are allowed' }))
    render(<DocumentsPage childId={1} />)
    await screen.findByText('Henüz doküman yok.')

    chooseFile(pdfFile())
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }))

    expect(await screen.findByText('Only PDF, JPEG and PNG files are allowed')).toBeTruthy()
  })

  it('downloads the file with the token and its original name (FR-M6-04)', async () => {
    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' })
    fetchMock
      .mockResolvedValueOnce(response(200, [REPORT]))
      .mockResolvedValueOnce(response(200, null, blob))
    const createObjectURL = vi.fn(() => 'blob:report')
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    render(<DocumentsPage childId={1} />)
    fireEvent.click(await screen.findByRole('button', { name: 'report.pdf dosyasını indir' }))

    await waitFor(() => expect(click).toHaveBeenCalled())
    expect(fetchMock.mock.calls[1][0]).toBe('/api/documents/7/file')
    expect(createObjectURL).toHaveBeenCalledWith(blob)
  })
})