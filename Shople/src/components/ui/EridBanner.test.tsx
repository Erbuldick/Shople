import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import EridBanner from './EridBanner'

describe('EridBanner', () => {
  it('показывает erid-токен, когда он есть', () => {
    render(<EridBanner videoId="v1" eridToken="ERID-TOKEN-123" />)
    expect(screen.getByText('ERID-TOKEN-123')).toBeInTheDocument()
  })

  it('показывает «Реклама», когда токена нет', () => {
    render(<EridBanner videoId="v1" eridToken={null} />)
    expect(screen.getByText('Реклама')).toBeInTheDocument()
  })

  it('показывает имя автора, когда передано', () => {
    render(<EridBanner videoId="v1" authorName="Иван" />)
    expect(screen.getByText('@Иван')).toBeInTheDocument()
  })
})
