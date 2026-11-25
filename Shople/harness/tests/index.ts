// Harness — точка входа для тестов Shople.
// Фактические тесты лежат рядом с кодом: src/**/*.test.ts(x)
// Запуск: npm test        (однократно)
//         npm run test:watch (в режиме наблюдения)
//
// См. harness/harness-config.json — карту наборов тестов.
// Этот файл оставлен как документация точки входа и в прогон не включается
// (исключён в vitest.config.ts).

export const HARNESS_ENTRY = 'npm test'