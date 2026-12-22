// File path: frontend/src/components/ui.test.jsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CarImage, Field, Modal, Pagination } from './ui'

describe('Field', () => {
  it('connects the label and the error message to the input', () => {
    render(<Field label="Price" error="Price is wrong.">{(p) => <input {...p} />}</Field>)
    const input = screen.getByLabelText('Price')
    expect(input).toBeInvalid()
    expect(input).toHaveAccessibleDescription('Price is wrong.')
  })
})

describe('Pagination', () => {
  it('is hidden when everything fits on one page', () => {
    const { container } = render(<Pagination page={1} count={12} onChange={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('moves between pages and stops at the ends', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<Pagination page={1} count={25} onChange={onChange} />)
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(onChange).toHaveBeenCalledWith(2)
    rerender(<Pagination page={3} count={25} onChange={onChange} />)
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
  })
})

describe('Modal', () => {
  it('takes the focus and closes with Escape', async () => {
    const onClose = vi.fn()
    render(<Modal title="Edit" onClose={onClose}><p>Body</p></Modal>)
    expect(screen.getByRole('dialog', { name: 'Edit' })).toContainElement(document.activeElement)
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('CarImage', () => {
  it('shows a described placeholder when there is no photo', () => {
    render(<CarImage image={null} alt="2022 Kia Picanto" />)
    expect(screen.getByRole('img', { name: '2022 Kia Picanto' })).toHaveTextContent('No photo yet')
  })
})
