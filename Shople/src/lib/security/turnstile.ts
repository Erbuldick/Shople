/**
 * Константы Turnstile, безопасные для клиента: здесь нет серверных секретов,
 * поэтому модуль можно импортировать и в браузерный компонент.
 */
export const TURNSTILE_SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

/** Site key — публичный, попадает в бандл. */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

/** Включена ли капча на клиенте. */
export const CAPTCHA_ENABLED = Boolean(TURNSTILE_SITE_KEY)
