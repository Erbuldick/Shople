/**
 * Политика паролей.
 *
 * Одна и та же проверка на клиенте (подсказки и индикатор) и на сервере
 * (окончательное решение). Требования сознательно умеренные: длинная фраза
 * надёжнее «P@ssw0rd!», а лишние запреты заставляют писать пароль на стикере.
 */
import { normalizeEmail } from '@/lib/security/sanitize'

export const MIN_PASSWORD_LENGTH = 10
export const MAX_PASSWORD_LENGTH = 200

/**
 * Частые пароли и их «украшения». Полный список утёкших проверяет Supabase
 * (leaked password protection), здесь — то, что встречается у нас постоянно.
 */
export const COMMON_PASSWORDS = new Set([
  '123456', '1234567', '12345678', '123456789', '1234567890', 'qwerty', 'qwerty123',
  'password', 'password1', 'password123', 'qwerty123456', '111111', '000000', 'abc123',
  'iloveyou', 'admin', 'admin123', 'administrator', 'welcome', 'welcome123', 'monkey',
  'dragon', 'letmein', 'football', 'baseball', 'sunshine', 'princess', 'login', 'passw0rd',
  'p@ssw0rd', 'qazwsx', 'zaq12wsx', '1q2w3e4r', '1qaz2wsx', 'qwe123', 'asd123', 'zxcvbnm',
  'trustno1', 'master', 'shadow', 'superman', 'batman', 'starwars', 'whatever', 'freedom',
  'hello123', 'test1234', 'testtest', 'parol', 'parol123', 'shople', 'shople123', 'shople2026',
  'йцукен', 'йцукенгшщз', 'пароль', 'пароль123', 'привет', 'привет123', 'любовь', 'наташа',
  'татьяна', 'москва', 'россия', 'секрет', 'секретный',
])

export type PasswordIssue =
  | 'too_short'
  | 'too_long'
  | 'few_classes'
  | 'common'
  | 'contains_email'
  | 'repeated'

export interface PasswordCheck {
  ok: boolean
  issues: PasswordIssue[]
  /** 0…4 — для индикатора силы. */
  score: number
}

export const PASSWORD_ISSUE_TEXT: Record<PasswordIssue, string> = {
  too_short: `Минимум ${MIN_PASSWORD_LENGTH} символов`,
  too_long: `Максимум ${MAX_PASSWORD_LENGTH} символов`,
  few_classes: 'Нужны буквы и цифры (лучше ещё и заглавные или символы)',
  common: 'Такой пароль слишком часто встречается',
  contains_email: 'Пароль не должен содержать ваш email',
  repeated: 'Слишком много одинаковых символов подряд',
}

/** Сколько классов символов использовано: строчные, заглавные, цифры, прочие. */
function classesUsed(password: string): number {
  let count = 0
  if (/[a-zа-яё]/.test(password)) count += 1
  if (/[A-ZА-ЯЁ]/.test(password)) count += 1
  if (/\d/.test(password)) count += 1
  if (/[^A-Za-zА-Яа-яЁё0-9]/.test(password)) count += 1
  return count
}

/** Есть ли 4 одинаковых символа подряд или простой ряд вроде 1234/abcd. */
function hasRepeats(password: string): boolean {
  if (/(.)\1{3,}/.test(password)) return true

  const lower = password.toLowerCase()
  for (let i = 0; i + 3 < lower.length; i++) {
    const a = lower.charCodeAt(i)
    const b = lower.charCodeAt(i + 1)
    const c = lower.charCodeAt(i + 2)
    const d = lower.charCodeAt(i + 3)
    if (b - a === 1 && c - b === 1 && d - c === 1) return true
    if (a - b === 1 && b - c === 1 && c - d === 1) return true
  }

  return false
}

/** Проверка пароля. `email` — чтобы не разрешать пароль из части адреса. */
export function checkPassword(password: unknown, email?: string | null): PasswordCheck {
  const issues: PasswordIssue[] = []

  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    issues.push('too_short')
  }
  if (typeof password === 'string' && password.length > MAX_PASSWORD_LENGTH) {
    issues.push('too_long')
  }

  const value = typeof password === 'string' ? password : ''
  const classes = classesUsed(value)

  // Для длинной фразы хватает двух классов: длина важнее «украшений»
  const needed = value.length >= 16 ? 2 : 3
  if (value.length >= MIN_PASSWORD_LENGTH && classes < needed) issues.push('few_classes')

  if (COMMON_PASSWORDS.has(value.toLowerCase())) issues.push('common')
  if (value && hasRepeats(value)) issues.push('repeated')

  const normalized = normalizeEmail(email)
  const localPart = normalized.split('@')[0] ?? ''
  if (localPart.length >= 3 && value.toLowerCase().includes(localPart)) {
    issues.push('contains_email')
  }

  let score = 0
  if (value.length >= MIN_PASSWORD_LENGTH) score += 1
  if (value.length >= 14) score += 1
  if (classes >= 3) score += 1
  if (value.length >= 18 || classes === 4) score += 1

  return { ok: issues.length === 0, issues, score: Math.min(score, 4) }
}

/** Текст для интерфейса: первая проблема или все по порядку. */
export function describePasswordIssues(check: PasswordCheck): string[] {
  return check.issues.map((issue) => PASSWORD_ISSUE_TEXT[issue])
}

/** Подпись индикатора силы. */
export function passwordStrengthLabel(score: number): string {
  if (score <= 1) return 'Слабый'
  if (score === 2) return 'Средний'
  if (score === 3) return 'Хороший'
  return 'Сильный'
}
