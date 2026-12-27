# Shople — Deployment Guide

## Prerequisites

### Accounts needed:
- [Render](https://render.com) — хостинг приложения (web) и прокси
- [Supabase](https://supabase.com) — база, auth, Storage для картинок
- [Cloudflare R2](https://developers.cloudflare.com/r2/) — **видео** (egress бесплатный)
- [Mobzio](https://mobzio.com) — deeplinks (optional for v1)

> **Почему видео не в Supabase.** Пока видео раздавались из Supabase Storage,
> бесплатный план выбрал квоту кэшированного трафика, и проект получил `402`
> на всех сервисах — упали вход, лента и загрузка. Поэтому видео уходят в R2
> (см. раздел «Хранилище видео» ниже). В Supabase остаются база, Auth, обложки
> и аватары — их трафик измеряется мегабайтами.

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

> **Не используется.** Прод живёт на Render (`web` + `proxy`). Раздел оставлен
> как справка, если понадобится переехать на статический хостинг.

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

> **Исторический раздел.** Прокси в `proxy/` писался под VdoHide, но
> провайдер так и не выдал API-ключ (страница ключей отдаёт ошибку), поэтому
> сейчас видео грузятся напрямую в Cloudflare R2 из `POST /api/upload`.
> Раздел оставлен как справка по прежней схеме.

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

### VdoHide Setup (историческое, не используется)

> Сервис не выдал API-ключ (страница ключей отдаёт ошибку), поэтому видео
> грузятся в R2. Раздел оставлен, чтобы было понятно, откуда взялся `proxy/`.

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

## 4. Хранилище видео: Cloudflare R2

### Зачем
Egress R2 не тарифицируется вообще, 10 ГБ хранения и миллион записей в месяц —
бесплатно ([прайс R2](https://developers.cloudflare.com/r2/pricing/)). Трафик
просмотров больше не расходует квоту Supabase.

### Создать бакет
1. Cloudflare dashboard → R2 → **Create bucket**, имя: `shople-videos`.
2. Region: Automatic.
3. Включить публичный доступ к объектам: bucket → Settings → **Public access**
   → либо `r2.dev`-домен (для теста), либо свой домен (для прода).
   Скопировать получившийся домен — это `R2_PUBLIC_BASE_URL`.

### Создать токен
1. R2 → **Manage R2 API Tokens** → Create API token.
2. Permissions: **Object Read & Write**, ограничить одним бакетом `shople-videos`.
3. Сохранить `Access Key ID` и `Secret Access Key` (секрет показывается один раз),
   `Account ID` виден в правом верхнем углу R2.

### CORS для плеера
Bucket → Settings → CORS policy: разрешить `GET`, `HEAD` (и `Range` для перемотки)
с домена приложения:

```json
[
  {
    "AllowedOrigins": ["https://your-domain.example"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["Content-Length", "Content-Range", "Accept-Ranges"],
    "MaxAgeSeconds": 86400
  }
]
```

### Переменные окружения
```
R2_ACCOUNT_ID=your-account-id
R2_ACCESS_KEY_ID=your-access-key
R2_SECRET_ACCESS_KEY=your-secret-key
R2_BUCKET=shople-videos
R2_PUBLIC_BASE_URL=https://pub-xxxxxxxx.r2.dev
```

Все пять обязательны. Если хотя бы одной нет, приложение работает как раньше —
пишет видео в Supabase Storage. Это аварийный откат без правки кода.

### Перенести уже загруженные видео
```bash
cd Shople
SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
SUPABASE_SERVICE_KEY=your-service-role-key \
R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
R2_BUCKET=shople-videos R2_PUBLIC_BASE_URL=https://pub-xxxxxxxx.r2.dev \
node scripts/migrate-videos-to-r2.mjs            # пробный прогон, ничего не меняет

# затем перенос и, при желании, очистка Supabase Storage:
node scripts/migrate-videos-to-r2.mjs --apply --delete
```

### Проверить
1. Загрузить видео в приложении.
2. В базе `videos.hls_url` должен начинаться с `R2_PUBLIC_BASE_URL`.
3. Файл открывается по этому адресу (`curl -I`), в Supabase Storage новых
   видео нет.

### Если R2 вернёт 403
Почти всегда одно из двух: не включён публичный доступ к бакету или у токена
нет прав на объекты. `SignatureDoesNotMatch` в ответе — про ключи токена.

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
| Render | 750 hours/month | $0 |
| Supabase | 500MB DB, 5GB egress (картинки и API) | $0 |
| Cloudflare R2 | 10GB storage, 1M записей, **egress бесплатный** | $0 |
| Mobzio | 200 transitions (trial) | $0-700₽ |

**Итого: $0/мес**, пока видео укладываются в 10 ГБ хранения R2.

### Про квоты Supabase

Бесплатный план ограничивает исходящий трафик, и превышение не «снижает
скорость», а **полностью блокирует проект**: все сервисы отвечают `402`,
включая Auth и базу. Ровно это случилось, когда видео раздавались из Storage.

Поэтому правило: **видео в R2, в Supabase — база, Auth и мелкие картинки**
(обложки ~100 КБ, аватары). Если проект всё же заблокирован по квоте, вариантов
два — перейти на Pro (снимает блокировку сразу) или ждать начала нового
периода; перенос файлов на блокировку не влияет, она снимается только этими
двумя способами.
