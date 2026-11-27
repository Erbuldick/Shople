import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Select from './Select'

const options = [
  { value: '', label: 'Без категории' },
  { value: 'fashion', label: 'Мода' },
  { value: 'tech', label: 'Техника' },
]

describe('Select', () => {
  it('показывает выбранное значение', () => {
    render(<Select value="tech" onChange={() => {}} options={options} />)
    expect(screen.getByText('Техника')).toBeTruthy()
  })

  it('показывает placeholder, если ничего не выбрано', () => {
    render(<Select value="" onChange={() => {}} options={options} placeholder="Выберите" />)
    expect(screen.getByText('Без категории')).toBeTruthy()
  })

  it('открывает список по клику', () => {
    render(<Select value="" onChange={() => {}} options={options} />)

    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('выбирает опцию и закрывает список', () => {
    const onChange = vi.fn()
    render(<Select value="" onChange={onChange} options={options} />)

    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(screen.getByText('Техника'))

    expect(onChange).toHaveBeenCalledWith('tech')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('закрывается по Escape', () => {
    render(<Select value="" onChange={() => {}} options={options} />)

    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('listbox')).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('закрывается по клику вне', () => {
    render(
      <div>
        <span data-testid="outside">вне</span>
        <Select value="" onChange={() => {}} options={options} />
      </div>
    )

    fireEvent.click(screen.getByRole('button'))
    fireEvent.mouseDown(screen.getByTestId('outside'))

    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('работает с клавиатуры: открытие, стрелка, Enter', () => {
    const onChange = vi.fn()
    render(<Select value="" onChange={onChange} options={options} />)

    const trigger = screen.getByRole('button')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(screen.getByRole('listbox')).toBeTruthy()

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })

    expect(onChange).toHaveBeenCalledWith('tech')
  })

  it('не открывается и не меняет значение при disabled', () => {
    const onChange = vi.fn()
    render(<Select value="" onChange={onChange} options={options} disabled />)

    const trigger = screen.getByRole('button') as HTMLButtonElement
    expect(trigger.disabled).toBe(true)

    fireEvent.click(trigger)
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('выставляет aria-expanded', () => {
    render(<Select value="" onChange={() => {}} options={options} />)
    const trigger = screen.getByRole('button')

    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })
})
