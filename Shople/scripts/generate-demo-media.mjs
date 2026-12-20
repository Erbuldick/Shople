/**
 * Генерация демо-медиа для скриншотов портфолио.
 *
 * Когда бэкенд недоступен (Supabase заблокирован по квоте), приложение
 * запускается в демо-режиме (SHOPLE_DEMO=1) с фикстурами. Этим скриптом
 * создаются постеры видео и аватары авторов — без интернета и без ffmpeg,
 * только sharp и SVG.
 *
 *   node scripts/generate-demo-media.mjs
 *
 * Файлы кладутся в public/demo/ и коммитятся: демо-режим должен работать
 * сразу после клонирования, без внешних сервисов.
 */

import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

const OUT = 'public/demo'
await mkdir(OUT, { recursive: true })

const W = 720
const H = 1280

/** Общие defs: градиенты и мягкое свечение. */
function defs(colors) {
  return `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${colors.from}"/>
      <stop offset="1" stop-color="${colors.to}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="55%">
      <stop offset="0" stop-color="${colors.glow}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${colors.glow}" stop-opacity="0"/>
    </radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="42"/></filter>
  </defs>`
}

/** Фоновая «сцена»: градиент, свечение и мягкие пятна. */
function scene(colors) {
  return `
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="${W * 0.5}" cy="${H * 0.38}" r="260" fill="url(#glow)"/>
  <circle cx="${W * 0.18}" cy="${H * 0.16}" r="150" fill="${colors.blob}" opacity="0.30" filter="url(#blur)"/>
  <circle cx="${W * 0.88}" cy="${H * 0.62}" r="190" fill="${colors.blob}" opacity="0.22" filter="url(#blur)"/>
  <circle cx="${W * 0.70}" cy="${H * 0.10}" r="90" fill="${colors.blob}" opacity="0.18" filter="url(#blur)"/>`
}

/* --- Иллюстрации товаров: простые формы, но узнаваемые --- */

function lamp(accent) {
  return `
  <g transform="translate(360 540)">
    <ellipse cx="0" cy="150" rx="150" ry="20" fill="#000" opacity="0.35"/>
    <path d="M-140 -20 A140 140 0 0 1 140 -20 Z" fill="${accent}" opacity="0.95"/>
    <path d="M-140 -20 A140 140 0 0 1 140 -20 Z" fill="#fff" opacity="0.14"/>
    <rect x="-14" y="-20" width="28" height="180" rx="12" fill="#dfe6ff" opacity="0.9"/>
    <rect x="-90" y="150" width="180" height="26" rx="13" fill="#dfe6ff" opacity="0.9"/>
    <g opacity="0.5" stroke="${accent}" stroke-width="8" stroke-linecap="round">
      <line x1="-210" y1="-90" x2="-176" y2="-90"/>
      <line x1="176" y1="-140" x2="210" y2="-140"/>
      <line x1="150" y1="-210" x2="178" y2="-236"/>
    </g>
  </g>`
}

function headphones(accent) {
  return `
  <g transform="translate(360 540)">
    <ellipse cx="0" cy="170" rx="160" ry="22" fill="#000" opacity="0.35"/>
    <path d="M-150 40 A150 150 0 0 1 150 40" fill="none" stroke="${accent}" stroke-width="34"
          stroke-linecap="round"/>
    <rect x="-196" y="30" width="64" height="140" rx="30" fill="${accent}"/>
    <rect x="132" y="30" width="64" height="140" rx="30" fill="${accent}"/>
    <rect x="-188" y="46" width="48" height="108" rx="24" fill="#0d1020" opacity="0.55"/>
    <rect x="140" y="46" width="48" height="108" rx="24" fill="#0d1020" opacity="0.55"/>
  </g>`
}

function humidifier(accent) {
  return `
  <g transform="translate(360 560)">
    <ellipse cx="0" cy="170" rx="150" ry="20" fill="#000" opacity="0.35"/>
    <rect x="-120" y="-40" width="240" height="210" rx="40" fill="${accent}" opacity="0.95"/>
    <rect x="-120" y="-40" width="240" height="210" rx="40" fill="#fff" opacity="0.12"/>
    <ellipse cx="0" cy="-40" rx="120" ry="34" fill="#eaf3ff" opacity="0.85"/>
    <ellipse cx="0" cy="-40" rx="72" ry="18" fill="#0d1020" opacity="0.45"/>
    <g stroke="#dbe9ff" stroke-width="10" stroke-linecap="round" opacity="0.7" fill="none">
      <path d="M-40 -120 q22 -34 0 -68"/>
      <path d="M8 -140 q22 -40 0 -80"/>
      <path d="M56 -118 q22 -34 0 -68"/>
    </g>
  </g>`
}

function backpack(accent) {
  return `
  <g transform="translate(360 545)">
    <ellipse cx="0" cy="185" rx="150" ry="20" fill="#000" opacity="0.35"/>
    <rect x="-120" y="-60" width="240" height="240" rx="56" fill="${accent}"/>
    <rect x="-120" y="-60" width="240" height="240" rx="56" fill="#fff" opacity="0.12"/>
    <rect x="-86" y="10" width="172" height="120" rx="34" fill="#0d1020" opacity="0.30"/>
    <path d="M-70 -60 q70 -80 140 0" fill="none" stroke="${accent}" stroke-width="26"
          stroke-linecap="round" opacity="0.85"/>
    <rect x="-16" y="70" width="32" height="16" rx="8" fill="#eaf0ff" opacity="0.8"/>
  </g>`
}

function cream(accent) {
  return `
  <g transform="translate(360 545)">
    <ellipse cx="0" cy="185" rx="130" ry="18" fill="#000" opacity="0.35"/>
    <rect x="-96" y="-70" width="192" height="250" rx="44" fill="${accent}"/>
    <rect x="-96" y="-70" width="192" height="250" rx="44" fill="#fff" opacity="0.16"/>
    <rect x="-58" y="-120" width="116" height="56" rx="16" fill="#0d1020" opacity="0.35"/>
    <circle cx="0" cy="40" r="46" fill="#fff" opacity="0.22"/>
    <text x="0" y="52" font-family="sans-serif" font-size="26" font-weight="700"
          fill="#fff" text-anchor="middle" opacity="0.9">SPF</text>
  </g>`
}

function yogaMat(accent) {
  return `
  <g transform="translate(360 560)">
    <ellipse cx="0" cy="160" rx="170" ry="22" fill="#000" opacity="0.35"/>
    <rect x="-170" y="-30" width="250" height="170" rx="85" fill="${accent}"/>
    <ellipse cx="80" cy="55" rx="85" ry="85" fill="${accent}"/>
    <ellipse cx="80" cy="55" rx="46" ry="46" fill="#0d1020" opacity="0.45"/>
    <ellipse cx="80" cy="55" rx="20" ry="20" fill="${accent}" opacity="0.9"/>
    <rect x="-170" y="-30" width="250" height="170" rx="85" fill="#fff" opacity="0.10"/>
  </g>`
}

const VIDEOS = [
  {
    file: 'lamp',
    title: 'Лампа для рассады',
    price: '2 490 ₽',
    badge: 'OZON',
    accent: '#7aa2ff',
    colors: { from: '#101a3a', to: '#2b1b4a', glow: '#5b8cff', blob: '#7aa2ff' },
    art: lamp,
  },
  {
    file: 'headphones',
    title: 'Наушники с шумоподавлением',
    price: '7 990 ₽',
    badge: 'WILDBERRIES',
    accent: '#ff8ad8',
    colors: { from: '#24122e', to: '#3a1030', glow: '#d94bb0', blob: '#ff8ad8' },
    art: headphones,
  },
  {
    file: 'humidifier',
    title: 'Увлажнитель воздуха',
    price: '3 190 ₽',
    badge: 'ЯНДЕКС МАРКЕТ',
    accent: '#6ee7d8',
    colors: { from: '#0c2230', to: '#0b2b2a', glow: '#2ec9b8', blob: '#6ee7d8' },
    art: humidifier,
  },
  {
    file: 'backpack',
    title: 'Городской рюкзак',
    price: '4 590 ₽',
    badge: 'OZON',
    accent: '#ffb46b',
    colors: { from: '#2a1a0f', to: '#3d2410', glow: '#ff9a3c', blob: '#ffb46b' },
    art: backpack,
  },
  {
    file: 'cream',
    title: 'Крем для рук с SPF',
    price: '890 ₽',
    badge: 'WILDBERRIES',
    accent: '#ffa6b8',
    colors: { from: '#2a1220', to: '#3b1526', glow: '#ff6f96', blob: '#ffa6b8' },
    art: cream,
  },
  {
    file: 'yoga',
    title: 'Коврик для йоги',
    price: '2 190 ₽',
    badge: 'KASPI',
    accent: '#9be36b',
    colors: { from: '#122414', to: '#1c2f12', glow: '#6fce3a', blob: '#9be36b' },
    art: yogaMat,
  },
]

for (const video of VIDEOS) {
  // Подписей на постере нет намеренно: название, цену и маркетплейс рисует
  // интерфейс (описание кадра, карточка товара). Дублирование текста на
  // картинке и в оверлее накладывалось друг на друга в мобильной ленте.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${defs(video.colors)}
    ${scene(video.colors)}
    ${video.art(video.accent)}
  </svg>`

  await sharp(Buffer.from(svg)).jpeg({ quality: 84, mozjpeg: true }).toFile(`${OUT}/${video.file}.jpg`)
  console.log(`poster: ${video.file}.jpg`)
}

/* --- Аватары авторов --- */

const AVATARS = [
  { file: 'anna', initials: 'АС', from: '#6f5cff', to: '#b34bff' },
  { file: 'dmitry', initials: 'ДО', from: '#1f9d8b', to: '#3fc9a8' },
]

for (const avatar of AVATARS) {
  const size = 512
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs>
      <linearGradient id="a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${avatar.from}"/>
        <stop offset="1" stop-color="${avatar.to}"/>
      </linearGradient>
    </defs>
    <rect width="${size}" height="${size}" fill="url(#a)"/>
    <circle cx="${size * 0.5}" cy="${size * 0.42}" r="110" fill="#ffffff" opacity="0.18"/>
    <text x="50%" y="58%" font-family="sans-serif" font-size="190" font-weight="700"
          fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${avatar.initials}</text>
  </svg>`

  await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toFile(`${OUT}/${avatar.file}.jpg`)
  console.log(`avatar: ${avatar.file}.jpg`)
}

console.log('Готово: public/demo/')
