import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { callsTo, json, mockApi } from '../test/mockApi'
import { EnquiryForm, TestDriveForm } from './ContactForms'

const ok = json(201, { reference: 42, detail: 'Thank you!' })

describe('EnquiryForm', () => {
  it('shows field errors and does not call the API when the form is invalid', async () => {
    const fetchMock = mockApi({})
    render(<EnquiryForm />)
    await userEvent.click(screen.getByRole('button', { name: /send enquiry/i }))
    expect(screen.getByText('Please enter your full name.')).toBeInTheDocument()
    expect(screen.getByText(/phone number is required/i)).toBeInTheDocument()
    expect(screen.getByText(/short message/i)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('submits a valid enquiry for the selected vehicle and shows the reference', async () => {
    const fetchMock = mockApi({ 'POST /api/public/enquiries/': ok })
    render(<EnquiryForm vehicleId={7} vehicleTitle="2022 Toyota Corolla" />)
    await userEvent.type(screen.getByLabelText(/full name/i), 'Mona Adel')
    await userEvent.click(screen.getByRole('radio', { name: 'Email' }))
    await userEvent.type(screen.getByRole('textbox', { name: /^email/i }), 'mona@example.com')
    await userEvent.click(screen.getByRole('button', { name: /send enquiry/i }))
    expect(await screen.findByText(/Reference #42/)).toBeInTheDocument()
    const body = JSON.parse(callsTo(fetchMock, 'POST /api/public/enquiries/')[0][1].body)
    expect(body).toMatchObject({ full_name: 'Mona Adel', email: 'mona@example.com', contact_method: 'EMAIL', vehicle: 7 })
    expect(body.message).toContain('2022 Toyota Corolla')
  })

  it('shows server-side field errors next to the field', async () => {
    mockApi({ 'POST /api/public/enquiries/': json(400, { vehicle: ['This vehicle is no longer available.'] }) })
    render(<EnquiryForm vehicleId={7} vehicleTitle="Car" />)
    await userEvent.type(screen.getByLabelText(/full name/i), 'Omar Khaled')
    await userEvent.type(screen.getByRole('textbox', { name: /^phone/i }), '+20 100 111 2233')
    await userEvent.click(screen.getByRole('button', { name: /send enquiry/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/correct the highlighted fields/i)
  })
})

describe('TestDriveForm', () => {
  const fill = async (when) => {
    await userEvent.type(screen.getByLabelText(/full name/i), 'Omar Khaled')
    await userEvent.type(screen.getByRole('textbox', { name: /^phone/i }), '+20 100 111 2233')
    const input = screen.getByLabelText(/preferred date & time/i)
    await userEvent.clear(input)
    await userEvent.type(input, when)
    await userEvent.click(screen.getByRole('button', { name: /request test drive/i }))
  }
  const nextWeek = () => {
    const d = new Date(Date.now() + 7 * 864e5)
    if (d.getUTCDay() === 5) d.setUTCDate(d.getUTCDate() + 1) // closed on Friday
    return d.toISOString().slice(0, 10)
  }

  it('labels the field with the showroom time zone', () => {
    mockApi({})
    render(<TestDriveForm vehicleId={3} />)
    expect(screen.getByLabelText(/preferred date & time \(cairo time\)/i)).toBeInTheDocument()
  })

  it('rejects times outside showroom hours without calling the API', async () => {
    const fetchMock = mockApi({})
    render(<TestDriveForm vehicleId={3} />)
    await fill(`${nextWeek()}T22:00`)
    expect(screen.getByText(/during showroom hours/i)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects the weekly closing day without calling the API', async () => {
    const fetchMock = mockApi({})
    render(<TestDriveForm vehicleId={3} />)
    const friday = new Date(Date.now() + 7 * 864e5)
    while (friday.getUTCDay() !== 5) friday.setUTCDate(friday.getUTCDate() + 1)
    await fill(`${friday.toISOString().slice(0, 10)}T11:00`)
    expect(screen.getByText(/closed on Friday/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['2026-12-23', '2026-12-24', '2026-12-25'])('suggests an open day by default (today is %s)', (today) => {
    vi.useFakeTimers({ now: new Date(`${today}T10:00:00Z`) })
    mockApi({})
    render(<TestDriveForm vehicleId={3} />)
    const expected = today === '2026-12-23' ? '2026-12-24T11:00' : '2026-12-26T11:00'
    expect(screen.getByLabelText(/preferred date & time/i)).toHaveValue(expected)
  })

  it('sends the time exactly as entered (showroom local time, no UTC conversion)', async () => {
    const fetchMock = mockApi({ 'POST /api/public/test-drives/': ok })
    render(<TestDriveForm vehicleId={3} />)
    const day = nextWeek()
    await fill(`${day}T10:30`)
    expect(await screen.findByText(/Reference #42/)).toBeInTheDocument()
    const body = JSON.parse(callsTo(fetchMock, 'POST /api/public/test-drives/')[0][1].body)
    expect(body.preferred_datetime).toBe(`${day}T10:30`)
    expect(body.vehicle).toBe(3)
  })
})
