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
  fileFilter: (req, file, cb) => {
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
async function supabaseRequest(method, path, data = null) {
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

// POST /api/upload — Upload video to VdoHide
app.post('/api/upload', uploadLimiter, upload.single('video'), async (req, res) => {
  try {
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
    const formData = new FormData()
    formData.append('file', new Blob([req.file.buffer]), req.file.originalname)
    formData.append('title', title)

    const vdohideResponse = await axios.post(
      `${VDOHIDE_API_URL}/v1/videos`,
      formData,
      {
        headers: {
          'Authorization': `Bearer ${VDOHIDE_API_KEY}`,
          ...formData.getHeaders?.() || {},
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
  } catch (error) {
    console.error('Upload error:', error.response?.data || error.message)
    res.status(500).json({
      error: 'Upload failed',
      details: error.response?.data?.message || error.message,
    })
  }
})

// POST /webhooks/vdohide — Handle VdoHide webhook
app.post('/webhooks/vdohide', async (req, res) => {
  try {
    const { video_id, status, hls_url } = req.body

    console.log(`Webhook received: ${video_id} — ${status}`)

    // Update video status in Supabase
    await supabaseRequest('PATCH', `/videos?vdohide_video_id=eq.${video_id}`, {
      status,
      hls_url: hls_url || null,
      updated_at: new Date().toISOString(),
    })

    res.status(200).send('OK')
  } catch (error) {
    console.error('Webhook error:', error.message)
    res.status(500).json({ error: 'Webhook processing failed' })
  }
})

// GET /api/videos/published — Get published videos (for frontend)
app.get('/api/videos/published', async (req, res) => {
  try {
    const videos = await supabaseRequest('GET', '/videos?select=*,profiles(display_name)')

    // Filter only published videos
    const publishedVideos = videos.filter((v) => v.status === 'published')

    // Get linked products for each video
    const videosWithProducts = await Promise.all(
      publishedVideos.map(async (video) => {
        const products = await supabaseRequest('GET', `/video_products?video_id=eq.${video.id}&select=products(*)`)
        return {
          ...video,
          products: products.map(vp => vp.products).filter(Boolean),
        }
      })
    )

    res.json(videosWithProducts)
  } catch (error) {
    console.error('Fetch videos error:', error.message)
    res.status(500).json({ error: 'Failed to fetch videos' })
  }
})

// POST /api/mobzio/deeplink — Generate Mobzio deeplink
app.post('/api/mobzio/deeplink', async (req, res) => {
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
  } catch (error) {
    console.error('Mobzio deeplink error:', error.message)
    res.status(500).json({ error: 'Failed to generate deeplink' })
  }
})

// Helper: Detect marketplace from URL
function detectMarketplace(url) {
  if (url.includes('wildberries.ru')) return 'wb'
  if (url.includes('ozon.ru')) return 'ozon'
  if (url.includes('market.yandex') || url.includes('market.ru')) return 'yandex'
  if (url.includes('kaspi.kz')) return 'kaspi'
  return 'wb' // default
}

// Helper: Extract product ID from URL
function extractProductId(url, marketplace) {
  const parts = url.split('/')
  return parts[parts.length - 1] || ''
}

// Start server
app.listen(PORT, () => {
  console.log(`Proxy server running on port ${PORT}`)
})
