# Shople — Deployment Guide

## Prerequisites

### Accounts needed:
- [Vercel](https://vercel.com) — frontend hosting
- [Render](https://render.com) — proxy service hosting
- [Supabase](https://supabase.com) — database + auth
- [VdoHide](https://vdohide.com) — video hosting + HLS
- [Mobzio](https://mobzio.com) — deeplinks (optional for v1)

---

## 1. Supabase Setup

### Create Project
1. Go to supabase.com → New Project
2. Select region: EU (Europe) for GDPR compliance
3. Set strong database password
4. Wait for provisioning (2-3 minutes)

### Run Migrations
```bash
# Install Supabase CLI
npm install -g supabase

# Link to project
supabase link --project-ref YOUR_PROJECT_REF

# Apply migrations
supabase db push
```

### Get Credentials
1. Go to Project Settings → API
2. Copy `URL` and `anon public` key
3. Go to Project Settings → Database → Connection string → Pooler
4. Copy `Service Role Key` (keep secret!)

---

## 2. Vercel Deployment (Frontend)

### Connect Repository
```bash
# From Shople directory
git init
git add .
git commit -m "Initial Shople setup"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/shople.git
git push -u origin main
```

### Deploy to Vercel
1. Go to vercel.com → Import project
2. Select GitHub repository
3. Environment Variables:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   NEXT_PUBLIC_PROXY_URL=https://shople-proxy.onrender.com
   ```
4. Deploy!

### Verify
- Visit `https://your-project.vercel.app`
- Check all pages load correctly
- Test login/register flow

---

## 3. Render Deployment (Proxy)

### Setup Render Service
1. Go to render.com → New → Web Service
2. Connect GitHub repository
3. Configure:
   - **Name:** shople-proxy
   - **Environment:** Node
   - **Build Command:** `cd proxy && npm install && npm run build`
   - **Start Command:** `cd proxy && npm start`
   - **Instance Type:** Free

### Environment Variables
```
NODE_ENV=production
VDOHIDE_API_KEY=your-vdohide-api-key
VDOHIDE_API_URL=https://api.vdohide.com
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
PORT=10000
```

### Webhooks Setup
1. Get your Render URL: `https://shople-proxy.onrender.com`
2. Go to VdoHide Dashboard → Settings → Webhooks
3. Add webhook URL: `https://shople-proxy.onrender.com/webhooks/vdohide`
4. Select events: `video.completed`, `video.failed`

### Verify
```bash
curl https://shople-proxy.onrender.com/api/videos/published
# Should return [] or list of published videos
```

---

## 4. VdoHide Setup

### Create Account
1. Go to vdohide.com → Sign Up
2. Get API Key from dashboard

### Configure
- Store API key in Render environment variables
- Test upload via proxy:
```bash
curl -X POST https://shople-proxy.onrender.com/api/upload \
  -F "video=@test.mp4" \
  -F "title=Test Video" \
  -F "productUrl=https://wildberries.ru/catalog/12345"
```

---

## 5. Mobzio Setup (Optional)

### Create Account
1. Go to mobzio.com → Sign Up
2. Connect marketplaces: Wildberries, Ozon, Yandex Market, Kaspi
3. Get API Key

### Configure
- Add to Render env: `MOBZIO_API_KEY=your-key`
- Test deeplink generation:
```bash
curl -X POST https://shople-proxy.onrender.com/api/mobzio/deeplink \
  -H "Content-Type: application/json" \
  -d '{"marketplace":"wb","productId":"12345","productUrl":"https://wildberries.ru/product/12345"}'
```

---

## 6. Domain Setup (Optional)

### Custom Domain on Vercel
1. Go to Vercel → Settings → Domains
2. Add your domain (e.g., `shople.com`)
3. Update DNS records:
   - `CNAME` for `www` → `cname.vercel-dns.com`
   - `A` for `@` → Vercel IP

### SSL Certificate
- Vercel provides free SSL automatically
- Wait 5-10 minutes for propagation

---

## 7. Monitoring & Analytics

### Vercel Analytics
- Built-in page view tracking
- Enable in Vercel Dashboard → Analytics

### Supabase Dashboard
- Monitor database usage
- Check RLS policies
- View query performance

### Render Metrics
- Service uptime
- Request count
- Response times

---

## Troubleshooting

### Build fails on Vercel
```bash
# Check Next.js build logs in Vercel dashboard
# Common issues:
# 1. Missing environment variables
# 2. TypeScript errors (run `npm run type-check` locally)
# 3. Unbuilt dependencies (run `npm install` locally first)
```

### Proxy returns 502
- Check Render logs for errors
- Verify environment variables are set
- Ensure Supabase service key is valid

### CORS errors
- Update proxy to whitelist frontend domain
- Add headers in `index.ts`:
```typescript
app.use(cors({
  origin: ['https://your-project.vercel.app'],
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))
```

---

## Cost Estimate (Free Tier)

| Service | Free Limit | Monthly Cost |
|---------|-----------|--------------|
| Vercel | 100GB bandwidth | $0 |
| Render | 750 hours/month | $0 |
| Supabase | 500MB DB, 50k MAU | $0 |
| VdoHide | Free to start | $0 |
| Mobzio | 200 transitions (trial) | $0-700₽ |

**Total: $0/month** for prototype phase
