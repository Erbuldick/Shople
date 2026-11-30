import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import SkipLink from './SkipLink'

describe('SkipLink', () => {
  it('ведёт к основному содержимому', () => {
    render(<SkipLink />)

    const link = screen.getByTestId('skip-link')
    expect(link).toHaveTextContent('К основному содержимому')
    expect(link).toHaveAttribute('href', '#main-content')
  })

  it('скрыт по умолчанию и появляется при фокусе', () => {
    render(<SkipLink />)
    const link = screen.getByTestId('skip-link')

    // sr-only + focus:not-sr-only: не занимает место, пока не сфокусирован
    expect(link.className).toContain('sr-only')
    expect(link.className).toContain('focus:not-sr-only')
  })
})
