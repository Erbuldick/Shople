require('dotenv').config()
const { z } = require('zod')

const express = require('express')
const multer = require('multer')
const axios = require('axios')
const rateLimit = require('express-rate-limit')

const app = express()
const PORT = process.env.PORT || 3000

// Middleware
app.use(express.json({ limit: '1mb' }))

// Rate limiting — 100 запросов в 15 минут
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 минут
  max: 100,
  message: { error: 'Слишком много запросов. Попробуйте позже.' },
  standardHeaders: true,
  legacyHeaders: false,
})
app.use(limiter)

// Rate limiting для upload — строже
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 час
  max: 10,
  message: { error: 'Лимит загрузок: 10 видео в час' },
})

// Multer for file uploads (memory storage)
const storage = multer.memoryStorage()
const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB
  fileFilter: (req: any, file: any, cb: any) => {
    const allowedTypes = ['video/mp4', 'video/quicktime', 'video/avi', 'video/x-matroska', 'video/webm']
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('Неподдерживаемый тип файла'))
    }
  },
})

// Configuration
const VDOHIDE_API_URL = process.env.VDOHIDE_API_URL || 'https://api.vdohide.com'
const VDOHIDE_API_KEY = process.env.VDOHIDE_API_KEY
const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY

if (!VDOHIDE_API_KEY) {
  console.error('VDOHIDE_API_KEY is required')
  process.exit(1)
}

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_KEY are required')
  process.exit(1)
}

// Подпись вебхука (необязательна для локальной разработки, обязательна на проде)
const VDOHIDE_WEBHOOK_SECRET = process.env.VDOHIDE_WEBHOOK_SECRET
if (!VDOHIDE_WEBHOOK_SECRET) {
  console.warn('VDOHIDE_WEBHOOK_SECRET не задан — вебхук принимается без проверки подписи')
}

const WEBHOOK_STATUSES = ['draft', 'processing', 'published', 'rejected']
// Идентификатор VdoHide уходит в PostgREST-фильтр: только безопасный алфавит
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/

// Zod-валидация
const uploadSchema = z.object({
  title: z.string().min(1).max(200),
  productUrl: z.string().url().optional(),
})

const deeplinkSchema = z.object({
  marketplace: z.enum(['wb', 'ozon', 'yandex', 'kaspi']),
  productId: z.string().min(1),
  productUrl: z.string().url().optional(),
})

// Supabase client helper
async function supabaseRequest(method: string, path: string, data: any = null) {
  const response = await axios({
    method,
    url: `${SUPABASE_URL}/rest/v1${path}`,
    headers: {
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
    },
    data,
  })
  return response.data
}

/**
 * Проверяет access token пользователя через Supabase Auth.
 * Возвращает id пользователя или null.
 */
async function getUserIdFromRequest(req: any) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return null

  try {
    const response = await axios.get(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${token}`,
      },
    })
    return response.data?.id || null
  } catch {
    return null
  }
}

// POST /api/upload — Upload video to VdoHide
app.post('/api/upload', uploadLimiter, upload.single('video'), async (req: any, res: any) => {
  try {
    // Прокси пишет сервисным ключом в обход RLS — значит, вызывающего
    // нужно проверить по его access token, иначе любой может загрузить видео
    // от чужого имени.
    const creatorId = await getUserIdFromRequest(req)
    if (!creatorId) {
      return res.status(401).json({ error: 'Требуется авторизация' })
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' })
    }

    // Zod-валидация
    const validation = uploadSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({
        error: 'Invalid input',
        details: validation.error.errors,
      })
    }

    const { title, productUrl } = validation.data

    console.log(`Uploading video: ${title}`)

    // Step 1: Upload to VdoHide
    // Нативный FormData (Node 18+): axios сам выставляет multipart-заголовок
    // с boundary. Прежний вызов `formData.getHeaders()` у нативного FormData
    // не существует — запрос уходил без корректного Content-Type.
    const formData = new FormData()
    formData.append('file', new Blob([req.file.buffer]), req.file.originalname)
    formData.append('title', title)

    const vdohideResponse = await axios.post(
      `${VDOHIDE_API_URL}/v1/videos`,
      formData,
      {
        headers: {
          'Authorization': `Bearer ${VDOHIDE_API_KEY}`,
        },
      }
    )

    const { video_id, hls_url } = vdohideResponse.data

    console.log(`Video uploaded to VdoHide: ${video_id}`)

    // Step 2: Create product in Supabase
    let product = null
    if (productUrl) {
      const marketplace = detectMarketplace(productUrl)
      product = await supabaseRequest('POST', '/products', {
        marketplace,
        product_id: extractProductId(productUrl, marketplace),
        title,
        deeplink: productUrl,
      })
    }

    // Step 3: Create video entry in Supabase
    const video = await supabaseRequest('POST', '/videos', {
      creator_id: creatorId,
      title,
      vdohide_video_id: video_id,
      hls_url,
      status: 'processing',
    })

    // Step 4: Link video to product if exists
    if (product) {
      await supabaseRequest('POST', '/video_products', {
        video_id: video.id,
        product_id: product.id,
      })
    }

    res.json({
      success: true,
      video_id: video.id,
      vdohide_video_id: video_id,
      hls_url,
      status: 'processing',
    })
  } catch (error: any) {
    console.error('Upload error:', error.response?.data || error.message)
    res.status(500).json({
      error: 'Upload failed',
      details: error.response?.data?.message || error.message,
    })
  }
})

// POST /webhooks/vdohide — Handle VdoHide webhook
app.post('/webhooks/vdohide', async (req: any, res: any) => {
  try {
    // Подпись: без проверки любой мог переписать статус и hls_url любого видео
    if (VDOHIDE_WEBHOOK_SECRET) {
      const provided = req.get('x-webhook-secret') || req.query.secret
      if (provided !== VDOHIDE_WEBHOOK_SECRET) {
        return res.status(401).json({ error: 'Invalid webhook signature' })
      }
    }

    const { video_id, status, hls_url } = req.body || {}

    // video_id уходит прямо в PostgREST-фильтр: `x&id=neq.…` переписывал
    // условие и массово менял все видео. Пропускаем только безопасные id.
    if (typeof video_id !== 'string' || !SAFE_ID.test(video_id)) {
      return res.status(400).json({ error: 'Invalid video_id' })
    }

    if (!WEBHOOK_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' })
    }

    if (hls_url != null && (typeof hls_url !== 'string' || !/^https?:\/\//i.test(hls_url))) {
      return res.status(400).json({ error: 'Invalid hls_url' })
    }

    console.log(`Webhook received: ${video_id} — ${status}`)

    // Update video status in Supabase
    await supabaseRequest('PATCH', `/videos?vdohide_video_id=eq.${encodeURIComponent(video_id)}`, {
      status,
      hls_url: hls_url || null,
      updated_at: new Date().toISOString(),
    })

    res.status(200).send('OK')
  } catch (error: any) {
    console.error('Webhook error:', error.message)
    res.status(500).json({ error: 'Webhook processing failed' })
  }
})

// GET /api/videos/published — Get published videos (for frontend)
app.get('/api/videos/published', async (req: any, res: any) => {
  try {
    const videos = await supabaseRequest('GET', '/videos?select=*,profiles(display_name)')

    // Filter only published videos
    const publishedVideos = videos.filter((v: any) => v.status === 'published')

    // Get linked products for each video
    const videosWithProducts = await Promise.all(
      publishedVideos.map(async (video: any) => {
        const products = await supabaseRequest('GET', `/video_products?video_id=eq.${video.id}&select=products(*)`)
        return {
          ...video,
          products: products.map((vp: any) => vp.products).filter(Boolean),
        }
      })
    )

    res.json(videosWithProducts)
  } catch (error: any) {
    console.error('Fetch videos error:', error.message)
    res.status(500).json({ error: 'Failed to fetch videos' })
  }
})

// POST /api/mobzio/deeplink — Generate Mobzio deeplink
app.post('/api/mobzio/deeplink', async (req: any, res: any) => {
  try {
    const validation = deeplinkSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({
        error: 'Invalid input',
        details: validation.error.errors,
      })
    }

    const { marketplace, productId, productUrl } = validation.data

    // In production, this would call Mobzio API
    // For now, just return the product URL as deeplink
    const deeplink = productUrl || `https://${marketplace}.ru/product/${productId}`

    // Save to products table
    await supabaseRequest('POST', '/products', {
      marketplace,
      product_id: productId,
      deeplink,
    })

    res.json({ success: true, deeplink })
  } catch (error: any) {
    console.error('Mobzio deeplink error:', error.message)
    res.status(500).json({ error: 'Failed to generate deeplink' })
  }
})

// Helper: Detect marketplace from URL
function detectMarketplace(url: string) {
  if (url.includes('wildberries.ru')) return 'wb'
  if (url.includes('ozon.ru')) return 'ozon'
  if (url.includes('market.yandex') || url.includes('market.ru')) return 'yandex'
  if (url.includes('kaspi.kz')) return 'kaspi'
  return 'wb' // default
}

// Helper: Extract product ID from URL
function extractProductId(url: string, marketplace: string) {
  const parts = url.split('/')
  return parts[parts.length - 1] || ''
}

// Start server
app.listen(PORT, () => {
  console.log(`Proxy server running on port ${PORT}`)
})
