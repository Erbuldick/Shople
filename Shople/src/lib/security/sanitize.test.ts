import { describe, it, expect } from 'vitest'
import {
  clampText,
  hasScriptScheme,
  isValidEmail,
  isValidUsername,
  looksLikeHtml,
  normalizeEmail,
  sanitizeText,
  singleLine,
  stripControlChars,
} from './sanitize'

describe('stripControlChars', () => {
  it('убирает NUL и управляющие символы', () => {
    expect(stripControlChars('при\u0000вет\u0007')).toBe('привет')
  })

  it('убирает невидимые форматирующие символы (обман отображения)', () => {
    expect(stripControlChars('sho\u200Bple\u202E')).toBe('shople')
  })

  it('сохраняет перевод строки и таб — они легитимны в описании', () => {
    expect(stripControlChars('a\nb\tc')).toBe('a\nb\tc')
  })
})

describe('singleLine', () => {
  it('схлопывает переводы строк и повторные пробелы', () => {
    expect(singleLine('a\n\nb   c\td')).toBe('a b c d')
  })
})

describe('clampText', () => {
  it('обрезает по длине', () => {
    expect(clampText('abcdef', 3)).toBe('abc')
  })

  it('не режет суррогатную пару пополам', () => {
    // 😀 — два кодовых блока; граница на 2 не должна дать «полсмайла»
    const value = 'a😀b'
    const result = clampText(value, 2)
    expect(result).toBe('a')
    expect(result.length).toBe(1)
  })

  it('короткую строку возвращает как есть', () => {
    expect(clampText('abc', 10)).toBe('abc')
  })
})

describe('looksLikeHtml', () => {
  it('видит теги и сущности', () => {
    expect(looksLikeHtml('<script>alert(1)</script>')).toBe(true)
    expect(looksLikeHtml('<b>жирный</b>')).toBe(true)
    expect(looksLikeHtml('&lt;script&gt;')).toBe(true)
    expect(looksLikeHtml('&#60;img&#62;')).toBe(true)
  })

  it('не считает HTML обычный текст с математикой', () => {
    expect(looksLikeHtml('лампа < 2 кг')).toBe(false)
    expect(looksLikeHtml('товар 5 > 3')).toBe(false)
    expect(looksLikeHtml('a@b.ru')).toBe(false)
  })
})

describe('hasScriptScheme', () => {
  it('ловит опасные схемы', () => {
    expect(hasScriptScheme('javascript:alert(1)')).toBe(true)
    expect(hasScriptScheme('  JavaScript :alert(1)')).toBe(true)
    expect(hasScriptScheme('data:text/html,<script>')).toBe(true)
    expect(hasScriptScheme('vbscript:msgbox')).toBe(true)
  })

  it('не трогает обычные адреса', () => {
    expect(hasScriptScheme('https://ozon.ru/product/1')).toBe(false)
    expect(hasScriptScheme('почта@пример.рф')).toBe(false)
  })
})

describe('sanitizeText', () => {
  it('обрезает пробелы, убирает управляющие символы и лимит длины', () => {
    expect(sanitizeText('  привет\u0000  ', { max: 50 })).toBe('привет')
    expect(sanitizeText('x'.repeat(100), { max: 10 })).toHaveLength(10)
  })

  it('не-строки превращает в пустую строку', () => {
    expect(sanitizeText(null, { max: 10 })).toBe('')
    expect(sanitizeText(42, { max: 10 })).toBe('')
    expect(sanitizeText({ a: 1 }, { max: 10 })).toBe('')
  })

  it('многострочный режим сохраняет переводы строк', () => {
    expect(sanitizeText('a\nb', { max: 50, multiline: true })).toBe('a\nb')
    expect(sanitizeText('a\nb', { max: 50 })).toBe('a b')
  })

  it('сохраняет текст, который похож на HTML — экранирует React', () => {
    expect(sanitizeText('<b>текст</b>', { max: 50 })).toBe('<b>текст</b>')
  })
})

describe('normalizeEmail', () => {
  it('тримит и приводит к нижнему регистру', () => {
    expect(normalizeEmail('  User@Example.RU ')).toBe('user@example.ru')
  })

  it('убирает управляющие символы', () => {
    expect(normalizeEmail('a\u0000@b.ru')).toBe('a@b.ru')
  })
})

describe('isValidEmail', () => {
  it('принимает обычные адреса', () => {
    expect(isValidEmail('user@example.ru')).toBe(true)
    expect(isValidEmail('first.last+tag@sub.domain.com')).toBe(true)
  })

  it('отклоняет мусор', () => {
    expect(isValidEmail('')).toBe(false)
    expect(isValidEmail('no-at-sign')).toBe(false)
    expect(isValidEmail('two@at@sign.ru')).toBe(false)
    expect(isValidEmail('a@b')).toBe(false)
    expect(isValidEmail('a b@c.ru')).toBe(false)
    expect(isValidEmail('a@.ru')).toBe(false)
    expect(isValidEmail('a@b.')).toBe(false)
  })

  it('отклоняет инъекции в адресе', () => {
    expect(isValidEmail('a@b.ru<script>')).toBe(false)
    expect(isValidEmail('javascript:alert(1)@b.ru')).toBe(false)
    expect(isValidEmail('a@b.ru;DROP TABLE')).toBe(false)
  })

  it('отклоняет слишком длинные адреса', () => {
    expect(isValidEmail(`${'a'.repeat(65)}@b.ru`)).toBe(false)
    expect(isValidEmail(`a@${'b'.repeat(300)}.ru`)).toBe(false)
  })
})

describe('isValidUsername', () => {
  it('принимает латиницу, цифры, подчёркивание и точку', () => {
    expect(isValidUsername('anya_123')).toBe(true)
    expect(isValidUsername('e2e_test')).toBe(true)
  })

  it('отклоняет кириллицу, пробелы и короткие имена', () => {
    expect(isValidUsername('аня')).toBe(false)
    expect(isValidUsername('a b')).toBe(false)
    expect(isValidUsername('ab')).toBe(false)
    expect(isValidUsername('a'.repeat(33))).toBe(false)
  })
})
