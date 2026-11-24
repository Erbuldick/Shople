// Harness — тестовый entry point для Shople
// Запуск: npm test

// @ts-ignore - vitest будет добавлен позже
import { describe } from 'vitest'

describe('Shople Harness', () => {
  describe('Module 0: Project Setup', () => {
    // Тесты из harness/tests/test_00_project_setup.ts
  })

  describe('Module 1: Supabase Schema', () => {
    // Тесты из harness/tests/test_01_schema.ts
  })

  describe('Module 2: Supabase Auth', () => {
    // Тесты из harness/tests/test_02_auth.ts
  })

  // ... все модули последовательно
})
