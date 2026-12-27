import { describe, it, expect } from 'vitest'
import {
  COMMON_PASSWORDS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  checkPassword,
  describePasswordIssues,
  passwordStrengthLabel,
} from './password'

describe('checkPassword — длина', () => {
  it('отклоняет короткий пароль', () => {
    const result = checkPassword('Abc123')
    expect(result.ok).toBe(false)
    expect(result.issues).toContain('too_short')
  })

  it('принимает длинную фразу из двух классов', () => {
    const result = checkPassword('korovyi moloko svet')
    expect(result.ok).toBe(true)
  })

  it('отклоняет слишком длинный', () => {
    const result = checkPassword('a1B!'.repeat(MAX_PASSWORD_LENGTH))
    expect(result.issues).toContain('too_long')
  })

  it('не падает на не-строке', () => {
    expect(checkPassword(null).ok).toBe(false)
    expect(checkPassword(undefined).issues).toContain('too_short')
  })
})

describe('checkPassword — классы символов', () => {
  it('требует три класса для короткого пароля', () => {
    expect(checkPassword('abcdefghij').issues).toContain('few_classes')
    expect(checkPassword('abcdefghij1').issues).toContain('few_classes')
    expect(checkPassword('Kx9mtRq2Lp').ok).toBe(true)
  })

  it('длинной фразе хватает двух классов', () => {
    expect(checkPassword('korovyi moloko svet 2026').ok).toBe(true)
  })
})

describe('checkPassword — частые и предсказуемые', () => {
  it('отклоняет пароли из списка частых', () => {
    expect(COMMON_PASSWORDS.has('password123')).toBe(true)
    expect(checkPassword('password123').issues).toContain('common')
    expect(checkPassword('пароль123').issues).toContain('common')
  })

  it('отклоняет повторы и простые последовательности', () => {
    expect(checkPassword('Aaaa1111bbbb').issues).toContain('repeated')
    expect(checkPassword('Xyz1234!abcd').issues).toContain('repeated')
  })

  it('не отклоняет пароль с повторяющимися парами', () => {
    expect(checkPassword('KorovaMoloko22!').issues).not.toContain('repeated')
  })
})

describe('checkPassword — связь с email', () => {
  it('запрещает часть адреса в пароле', () => {
    const result = checkPassword('Sergeev2026!x', 'sergeev@example.ru')
    expect(result.issues).toContain('contains_email')
  })

  it('короткая часть адреса не учитывается', () => {
    const result = checkPassword('KorovaMoloko22!', 'ab@example.ru')
    expect(result.issues).not.toContain('contains_email')
  })
})

describe('checkPassword — сила', () => {
  it('короткий простой — низкий балл', () => {
    expect(checkPassword('abc123').score).toBeLessThanOrEqual(1)
  })

  it('длинный с четырьмя классами — максимальный', () => {
    expect(checkPassword('Korova!Moloko#2026y').score).toBe(4)
  })

  it('подпись соответствует баллам', () => {
    expect(passwordStrengthLabel(0)).toBe('Слабый')
    expect(passwordStrengthLabel(2)).toBe('Средний')
    expect(passwordStrengthLabel(3)).toBe('Хороший')
    expect(passwordStrengthLabel(4)).toBe('Сильный')
  })
})

describe('describePasswordIssues', () => {
  it('переводит коды в понятный текст', () => {
    const texts = describePasswordIssues(checkPassword('123'))

    expect(texts.length).toBeGreaterThan(0)
    expect(texts.join(' ')).toMatch(new RegExp(String(MIN_PASSWORD_LENGTH)))
  })
})
