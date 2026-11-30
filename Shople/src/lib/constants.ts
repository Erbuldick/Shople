/**
 * Лимиты, которые должны совпадать у клиента и сервера.
 *
 * Клиент проверяет размер файла до отправки, сервер — после. Когда значения
 * жили в двух местах, интерфейс обещал 500 МБ, а сервер резал на 100 МБ.
 */

/** Максимальный размер загружаемого видео. */
export const MAX_VIDEO_SIZE_MB = 100
export const MAX_VIDEO_SIZE_BYTES = MAX_VIDEO_SIZE_MB * 1024 * 1024

/** Сколько товаров можно привязать к одному видео. */
/** Сколько товаров одного маркетплейса можно привязать к одному видео. */
export const MAX_PRODUCTS_PER_MARKETPLACE = 5

/**
 * Абсолютный предел товаров у видео: по 5 на каждый маркетплейс
 * (WB, Ozon, Яндекс Маркет, Kaspi) плюс 5 товаров без маркетплейса.
 * Нужен как страховка от бесконечного списка, а не как бизнес-правило.
 */
export const MAX_PRODUCTS_PER_VIDEO = MAX_PRODUCTS_PER_MARKETPLACE * 5

/** Минимальная длина жалобы. */
export const MIN_REPORT_REASON_LENGTH = 10

/**
 * Обложка видео (кадр из самого ролика).
 * Размер ограничен: обложка уходит в ленту и в превью ссылок, гигантский
 * JPEG там не нужен.
 */
export const MAX_POSTER_SIZE_MB = 1.5
export const MAX_POSTER_SIZE_BYTES = Math.round(MAX_POSTER_SIZE_MB * 1024 * 1024)
export const POSTER_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
/** Ширина обложки в пикселях; высота — 16/9 от неё. */
export const POSTER_WIDTH = 720

/**
 * Аватар профиля: квадрат 512 px, JPEG. В навигации он 32 px, в профиле 96 px —
 * 512 хватает для retina и не раздувает вес.
 */
export const AVATAR_OUTPUT_SIZE = 512
export const MAX_AVATAR_SIZE_MB = 2
export const MAX_AVATAR_SIZE_BYTES = MAX_AVATAR_SIZE_MB * 1024 * 1024
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
